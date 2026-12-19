import fs from 'fs';
import Trip from '../models/trip.model.js';
import Post from '../models/post.model.js';
import { escapeHtml } from './sanitize.js';
import { publicMediaUrl } from '../services/storage.service.js';
import { tripPath } from './tripUrl.js';
import sanitizeHtml from 'sanitize-html';

const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1488646953014-85cb44e25828?auto=format&fit=crop&w=1200';
const POST_CONTENT_OPTIONS = {
  allowedTags: [
    'a',
    'b',
    'blockquote',
    'br',
    'code',
    'em',
    'h1',
    'h2',
    'h3',
    'h4',
    'i',
    'li',
    'ol',
    'p',
    'pre',
    'strong',
    'u',
    'ul',
  ],
  allowedAttributes: { a: ['href'] },
  allowedSchemes: ['http', 'https', 'mailto'],
  allowProtocolRelative: false,
};

const renderGuideArticle = (post) => {
  const sections = [];
  const planningDetails = [
    ['Destination', [post.region, post.state].filter(Boolean).join(', ')],
    ['Best time to visit', post.bestSeason],
    ['Permits', post.permits],
    ['Nearest airport', post.nearestHubs?.airport],
    ['Nearest railway station', post.nearestHubs?.railway],
    ['Road access', post.nearestHubs?.highway],
    ...Object.entries(post.budgetINR || {}).map(([tier, amount]) => [
      `${tier[0].toUpperCase()}${tier.slice(1)} budget`,
      Number.isFinite(amount) ? `INR ${amount} per person` : '',
    ]),
  ].filter(([, value]) => value);

  if (planningDetails.length) {
    sections.push(
      `<section><h2>Travel planning information</h2><dl>${planningDetails
        .map(([label, value]) => `<dt>${escapeHtml(label)}</dt><dd>${escapeHtml(value)}</dd>`)
        .join('')}</dl></section>`
    );
  }

  if (post.highlights?.length) {
    sections.push(
      `<section><h2>Top highlights</h2><ul>${post.highlights
        .map((highlight) => `<li>${escapeHtml(highlight)}</li>`)
        .join('')}</ul></section>`
    );
  }

  if (post.waypoints?.length) {
    sections.push(
      `<section><h2>Places to visit</h2><ol>${post.waypoints
        .map((place) => {
          const details = [
            Number.isFinite(place.distanceKm) && `Distance: ${place.distanceKm} km`,
            place.transport && `Getting there: ${place.transport}`,
            place.timing && `Timings: ${place.timing}`,
            place.entryFee && `Entry: ${place.entryFee}`,
            place.tip && `Tip: ${place.tip}`,
          ].filter(Boolean);
          return `<li><h3>${escapeHtml(place.name)}</h3>${place.description ? `<p>${escapeHtml(place.description)}</p>` : ''}${details.length ? `<p>${details.map(escapeHtml).join(' | ')}</p>` : ''}</li>`;
        })
        .join('')}</ol></section>`
    );
  }

  return `<article><h1>${escapeHtml(post.title || '')}</h1><div>${sanitizeHtml(
    post.content || '',
    POST_CONTENT_OPTIONS
  )}</div>${sections.join('')}</article>`;
};

const renderTripArticle = (trip) => {
  const heroImage = trip.stops?.find((stop) => stop.imageUrl && stop.imageSourceUrl);
  const stops = (trip.stops || [])
    .map((stop) => {
      const imageSourceUrl = stop.imageSourceUrl?.startsWith('https://commons.wikimedia.org/wiki/File:')
        ? stop.imageSourceUrl
        : '';
      const imageUrl = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//i.test(stop.imageUrl || '')
        ? stop.imageUrl
        : '';
      const sourceUrl = stop.sourceUrl?.startsWith('https://')
        ? stop.sourceUrl
        : '';
      return `<li>${imageUrl && imageSourceUrl ? `<img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(stop.name)}" loading="lazy"><p><a href="${escapeHtml(imageSourceUrl)}">Photo credit and license: Wikimedia Commons</a></p>` : ''}<h3>${escapeHtml(stop.name)}</h3>${stop.address ? `<p>${escapeHtml(stop.address)}</p>` : ''}${stop.description ? `<p>${escapeHtml(stop.description)}</p>` : '<p>Selected place on this trip itinerary.</p>'}${sourceUrl ? `<p><a href="${escapeHtml(sourceUrl)}">Source: ${escapeHtml(stop.descriptionSource || 'Wikipedia')}</a></p>` : ''}</li>`;
    })
    .join('');
  const inlineMarkdown = (value) =>
    escapeHtml(value)
      .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
      .replace(/\*(.+?)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>');
  const itinerary = (trip.itinerary || '')
    .split(/\r?\n\s*\r?\n/)
    .map((block) => {
      const lines = block.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      if (!lines.length) return '';
      const heading = lines[0].match(/^#{1,6}\s+(.+)$/);
      if (heading) return `<h3>${inlineMarkdown(heading[1])}</h3>`;
      if (lines.every((line) => /^[-*]\s+/.test(line))) {
        return `<ul>${lines.map((line) => `<li>${inlineMarkdown(line.replace(/^[-*]\s+/, ''))}</li>`).join('')}</ul>`;
      }
      if (lines.every((line) => /^\d+[.)]\s+/.test(line))) {
        return `<ol>${lines.map((line) => `<li>${inlineMarkdown(line.replace(/^\d+[.)]\s+/, ''))}</li>`).join('')}</ol>`;
      }
      if (lines.every((line) => /^\|.*\|$/.test(line))) {
        return `<pre>${escapeHtml(lines.join('\n'))}</pre>`;
      }
      return `<p>${lines.map(inlineMarkdown).join('<br>')}</p>`;
    })
    .join('');
  const heroImageUrl = /^https:\/\/(?:upload|thumb)\.wikimedia\.org\//i.test(heroImage?.imageUrl || '')
    ? heroImage.imageUrl
    : '';
  return `<article>${heroImageUrl ? `<img src="${escapeHtml(heroImageUrl)}" alt="${escapeHtml(trip.destination)} travel guide">` : ''}<h1>${escapeHtml(trip.title)}</h1><p>${escapeHtml(trip.destination)} · ${trip.days} ${trip.days === 1 ? 'day' : 'days'} · ${escapeHtml(trip.budget)} budget</p><h2>Places in this trip</h2><ol>${stops}</ol><h2>Day-by-day itinerary</h2>${itinerary}</article>`;
};

let cachedIndex;
const readIndex = (indexFile) => {
  if (cachedIndex === undefined) {
    try {
      cachedIndex = fs.readFileSync(indexFile, 'utf8');
    } catch {
      cachedIndex = null;
    }
  }
  return cachedIndex;
};

export const renderWithMeta = (html, meta) => {
  const tags = [
    ['name="description"', meta.description],
    ['og:title', meta.title],
    ['og:description', meta.description],
    ['og:image', meta.image],
    ['og:url', meta.url],
    ['og:type', 'article'],
  ]
    .filter(([, value]) => value)
    .map(([property, value]) =>
      property.startsWith('name=')
        ? `<meta ${property} content="${escapeHtml(value)}">`
        : `<meta property="${property}" content="${escapeHtml(value)}">`
    )
    .join('');
  const canonical = meta.url ? `<link rel="canonical" href="${escapeHtml(meta.url)}">` : '';
  const article = meta.trip ? renderTripArticle(meta.trip) : meta.article ? renderGuideArticle(meta.article) : '';
  // Function replacers: user text containing `$&` or `$'` must not be read as replacement patterns.
  // Site-wide defaults are removed first; crawlers use the first tag they find.
  return html
    .replace(/<meta property="og:(title|description|type|url|image)"[^>]*>\s*/g, '')
    .replace(/<meta name="description"[^>]*>\s*/g, '')
    .replace(/<link rel="canonical"[^>]*>\s*/g, '')
    .replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escapeHtml(meta.title)}</title>`)
    .replace('</head>', () => `${canonical}${tags}<meta name="twitter:card" content="summary_large_image"></head>`)
    .replace(/(<div id="root">)\s*(<\/div>)/, (_, open, close) => `${open}${article}${close}`);
};

const findMeta = async ({ shareId, slug }) => {
  if (shareId) {
    const trip = await Trip.findOne({ shareId, isPublic: true }).lean();
    if (!trip) return null;
    const place = trip.placeSlug ? await Post.findOne({ slug: trip.placeSlug }).select('image').lean() : null;
    return {
      title: `${trip.title} | TravelDiaries.live`,
      description: `${trip.days}-day ${trip.budget.toLowerCase()} trip plan for ${trip.destination}, including ${(trip.stops || []).length} selected ${(trip.stops || []).length === 1 ? 'place' : 'places'} and a day-by-day itinerary.`,
      image: place?.image || trip.stops?.find((stop) => stop.imageUrl)?.imageUrl || DEFAULT_IMAGE,
      canonicalPath: tripPath(trip),
      trip,
    };
  }
  const post = await Post.findOne({ slug })
    .select('title content image region state bestSeason nearestHubs budgetINR permits highlights waypoints')
    .lean();
  if (!post) return null;
  const plainDescription = sanitizeHtml(post.content, POST_CONTENT_OPTIONS)
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  return {
    title: `${post.title} | TravelDiaries.live`,
    description: plainDescription,
    image: post.image,
    article: post,
  };
};

// Chat apps don't run JavaScript, so shared links need preview tags in the initial HTML.
export const socialPreview = (indexFile) => async (req, res, next) => {
  try {
    const html = readIndex(indexFile);
    if (!html) return next();
    const meta = await findMeta(req.params);
    if (!meta) return next();
    const origin = process.env.PUBLIC_URL?.replace(/\/+$/, '') || `${req.protocol}://${req.get('host')}`;
    const image = publicMediaUrl(meta.image);
    res.type('html').send(
      renderWithMeta(html, {
        ...meta,
        image: image?.startsWith('/') ? origin + image : image,
        url: origin + (meta.canonicalPath || req.path),
      })
    );
  } catch (error) {
    next(error);
  }
};
