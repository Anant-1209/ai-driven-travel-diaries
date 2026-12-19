import 'dotenv/config';
import http from 'http';
import mongoose from 'mongoose';
import { createApp } from './app.js';
import { initSocket } from './socket/socketHandler.js';
import { logger, flushLogs, lokiEnabled } from './utils/logger.js';
import { closeRedis } from './utils/redis.js';
import { storageDriver } from './services/storage.service.js';
import Post from './models/post.model.js';
import { migrateDestinationCategories } from './utils/destinationCategory.js';

const REQUIRED_ENV = ['MONGO_URI', 'JWT_SECRET', 'FIREBASE_PROJECT_ID'];
const missingEnv = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missingEnv.length) {
  logger.error(`Missing required environment variables: ${missingEnv.join(', ')}`);
  process.exit(1);
}

if (process.env.NODE_ENV === 'production') {
  if (process.env.JWT_SECRET.length < 32) {
    logger.error('JWT_SECRET must be at least 32 characters in production');
    process.exit(1);
  }
  if (!process.env.PUBLIC_URL) logger.warn('PUBLIC_URL is not set; link previews will use the request host');
  if (storageDriver === 'local') logger.warn('Neither GCS_BUCKET nor CLOUDINARY_URL is set; uploads are stored on local disk');
}

const port = process.env.PORT || 3000;

// Mongoose does not retry a failed first connection, so keep trying; /readyz reports 503 meanwhile.
const connectWithRetry = async (attempt = 1) => {
  try {
    await mongoose.connect(process.env.MONGO_URI, {
      maxPoolSize: Number(process.env.MONGO_POOL_SIZE) || 10,
      minPoolSize: 1,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      family: 4,
    });
    logger.info('MongoDB is connected successfully');
    const updatedCategories = await migrateDestinationCategories(Post);
    if (updatedCategories.curatedGuidesUpdated || updatedCategories.generatedGuidesUpdated) {
      logger.info('Corrected destination categories', updatedCategories);
    }
  } catch (err) {
    const delay = Math.min(30000, 1000 * 2 ** attempt);
    logger.error(`MongoDB connection error (attempt ${attempt}): ${err.message}. Retrying in ${delay / 1000}s`);
    setTimeout(() => connectWithRetry(attempt + 1), delay);
  }
};
connectWithRetry();

const app = createApp();
const server = http.createServer(app);
// Longer than Google's load balancer idle timeout, so it never reuses a socket we already closed.
server.keepAliveTimeout = 620 * 1000;
server.headersTimeout = 621 * 1000;
const io = initSocket(server);

server.listen(port, () => {
  logger.info(`Server is running on port ${port}`);
  if (lokiEnabled) logger.info('Shipping logs to Grafana Loki');
});

// Cloud Run / Docker send SIGTERM before stopping an instance: finish in-flight requests, then exit.
let shuttingDown = false;
const shutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  logger.info(`${signal} received, shutting down gracefully`);
  setTimeout(() => process.exit(1), 9000).unref();
  // io.close() disconnects sockets and also closes the HTTP server once in-flight requests finish.
  io.close(async () => {
    await mongoose.disconnect().catch(() => {});
    await closeRedis().catch(() => {});
    await flushLogs();
    process.exit(0);
  });
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

process.on('unhandledRejection', (reason) => {
  logger.error(`Unhandled Rejection: ${reason instanceof Error ? reason.stack : reason}`);
});

// State is unknown after an uncaught exception; exit and let the process manager restart.
process.on('uncaughtException', (err) => {
  logger.error(`Uncaught Exception: ${err.stack}`);
  flushLogs().finally(() => process.exit(1));
});
