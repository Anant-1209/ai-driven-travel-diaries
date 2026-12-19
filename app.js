import express from 'express';
import path from 'path';
import helmet from 'helmet';
import morgan from 'morgan';
import cors from 'cors';
import compression from 'compression';
import mongoose from 'mongoose';
import cookieParser from 'cookie-parser';
import userRoutes from './routes/user.route.js';
import authRoutes from './routes/auth.route.js';
import postRoutes from './routes/post.route.js';
import commentRoutes from './routes/comment.route.js';
import aiRoutes from './routes/ai.route.js';
import messageRoutes from './routes/message.route.js';
import uploadRoutes from './routes/upload.route.js';
import tripRoutes from './routes/trip.route.js';
import storyRoutes from './routes/story.route.js';
import partnerRoutes from './routes/partner.route.js';
import newsletterRoutes from './routes/newsletter.route.js';
import advisoryRoutes from './routes/advisory.route.js';
import contactRoutes from './routes/contact.route.js';
import placesRoutes from './routes/places.route.js';
import { apiLimiter } from './middlewares/rateLimiter.js';
import { globalErrorMiddleware } from './middlewares/error.middleware.js';
import { errorHandler } from './utils/error.js';
import { getAllowedOrigins } from './utils/origins.js';
import { socialPreview } from './utils/socialMeta.js';
import { serveUploads } from './services/storage.service.js';
import { logger } from './utils/logger.js';
import Post from './models/post.model.js';
import Trip from './models/trip.model.js';
import { tripPath } from './utils/tripUrl.js';

// Third-party hosts the web app needs: Firebase sign-in, Google Fonts, map tiles and remote images.
const contentSecurityPolicy = {
  useDefaults: true,
  directives: {
    'script-src': ["'self'", 'https://apis.google.com', 'https://www.googletagmanager.com'],
    'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
    'font-src': ["'self'", 'data:', 'https://fonts.gstatic.com'],
    'img-src': ["'self'", 'data:', 'blob:', 'https:'],
    'media-src': ["'self'", 'blob:', 'https:'],
    'connect-src': [
      "'self'",
      'wss:',
      'https://*.googleapis.com',
      'https://*.google-analytics.com',
      'https://*.firebaseio.com',
    ],
    'frame-src': ["'self'", 'https://*.firebaseapp.com', 'https://accounts.google.com'],
  },
};

export const createApp = () => {
  const app = express();
  const rootDir = path.resolve();
  const clientDist = path.join(rootDir, 'client', 'dist');

  // Number of proxies in front of the app (Cloud Run: 1; Cloud Run behind a load balancer: 2).
  app.set('trust proxy', Number(process.env.TRUST_PROXY_HOPS ?? 1));
  app.disable('x-powered-by');

  // Probes run before rate limiting so health checks are never throttled.
  app.get('/healthz', (req, res) => res.json({ status: 'ok' }));
  app.get('/readyz', (req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.status(ready ? 200 : 503).json({ status: ready ? 'ready' : 'database unavailable' });
  });

  app.use(
    helmet({
      contentSecurityPolicy,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
      crossOriginEmbedderPolicy: false,
    })
  );
  app.use(compression());
  if (process.env.NODE_ENV !== 'test' && process.env.LOG_REQUESTS !== 'false') {
    app.use(
      process.env.NODE_ENV === 'production'
        ? // Structured fields so Grafana can filter by status/latency; no IP or query string (personal data).
          morgan((tokens, req, res) => {
            logger.info('request', {
              method: req.method,
              path: req.originalUrl.split('?')[0],
              status: Number(tokens.status(req, res)) || 0,
              ms: Number(tokens['response-time'](req, res)) || 0,
              bytes: Number(tokens.res(req, res, 'content-length')) || 0,
            });
            return null;
          })
        : morgan('dev')
    );
  }
  app.use(cors({ origin: getAllowedOrigins(), credentials: true }));
  app.use(cookieParser());
  app.use('/api/', apiLimiter);
  app.use(express.json({ limit: '1mb' }));

  app.use('/api/user', userRoutes);
  app.use('/api/auth', authRoutes);
  app.use('/api/post', postRoutes);
  app.use('/api/comment', commentRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/message', messageRoutes);
  app.use('/api/upload', uploadRoutes);
  app.use('/api/trip', tripRoutes);
  app.use('/api/story', storyRoutes);
  app.use('/api/partner', partnerRoutes);
  app.use('/api/newsletter', newsletterRoutes);
  app.use('/api/advisory', advisoryRoutes);
  app.use('/api/contact', contactRoutes);
  app.use('/api/places', placesRoutes);
  app.use('/api', (req, res, next) => next(errorHandler(404, 'API route not found')));

  // Dynamic sitemap for Google Search Console and web crawlers
  app.get('/sitemap.xml', async (req, res) => {
    try {
      const baseUrl = (process.env.PUBLIC_URL || 'https://traveldiaries.live').replace(/\/+$/, '');
      let posts = [];
      let tourPackages = [];
      if (mongoose.connection.readyState === 1) {
        try {
          posts = await Post.find({}).select('slug updatedAt').lean();
        } catch (error) {
          logger.warn('Sitemap post URLs unavailable; serving static URLs', {
            error: error.message,
          });
        }
        try {
          tourPackages = await Trip.find({ isTourPackage: true, isPublic: true })
            .select('shareId title destination updatedAt')
            .lean();
        } catch (error) {
          logger.warn('Sitemap tour package URLs unavailable', { error: error.message });
        }
      } else {
        logger.warn('MongoDB is not connected; serving static URLs only');
      }

      const staticPages = [
        { url: '/', changefreq: 'daily', priority: '1.0' },
        { url: '/destinations', changefreq: 'weekly', priority: '0.9' },
        { url: '/ai-planner', changefreq: 'weekly', priority: '0.9' },
        { url: '/plan-reel', changefreq: 'weekly', priority: '0.8' },
        { url: '/community', changefreq: 'daily', priority: '0.8' },
        { url: '/about', changefreq: 'monthly', priority: '0.5' },
        { url: '/privacy', changefreq: 'monthly', priority: '0.3' },
        { url: '/terms', changefreq: 'monthly', priority: '0.3' },
      ];

      const postUrls = posts
        .filter((p) => p && p.slug)
        .map(
          (p) => `  <url>
    <loc>${baseUrl}/post/${encodeURIComponent(p.slug)}</loc>
    <lastmod>${p.updatedAt ? new Date(p.updatedAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`
        )
        .join('\n');

      const tourPackageUrls = tourPackages
        .filter((trip) => trip?.shareId)
        .map(
          (trip) => `  <url>
    <loc>${baseUrl}${tripPath(trip)}</loc>
    <lastmod>${trip.updatedAt ? new Date(trip.updatedAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.6</priority>
  </url>`
        )
        .join('\n');

      const staticUrls = staticPages
        .map(
          (page) => `  <url>
    <loc>${baseUrl}${page.url}</loc>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`
        )
        .join('\n');

      const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${staticUrls}
${postUrls}
${tourPackageUrls}
</urlset>`;

      logger.info('Sitemap served', {
        urls: staticPages.length + posts.length + tourPackages.length,
        bytes: Buffer.byteLength(xml),
        userAgent: req.get('user-agent'),
      });
      res
        .status(200)
        .type('application/xml')
        .set({
          'Cache-Control': 'no-store, no-transform',
          'Content-Length': String(Buffer.byteLength(xml)),
        })
        .end(xml);
    } catch (error) {
      logger.error('Sitemap generation failed', { error: error.message, stack: error.stack });
      res.status(500).end();
    }
  });

  app.use('/uploads', serveUploads());
  app.get(
    ['/trip/:shareId', '/trip/:slug/:shareId', '/post/:slug'],
    socialPreview(path.join(clientDist, 'index.html'))
  );
  // Vite fingerprints files in /assets, so they can be cached forever; index.html must always be fresh.
  app.use(
    express.static(clientDist, {
      index: false,
      setHeaders: (res, filePath) => {
        res.setHeader(
          'Cache-Control',
          filePath.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache'
        );
      },
    })
  );
  app.get('/assets/*', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(404).type('text/plain').send('Built asset not found. Reload the page to fetch the latest application.');
  });
  app.get('*', (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(clientDist, 'index.html'));
  });

  app.use(globalErrorMiddleware);
  return app;
};
