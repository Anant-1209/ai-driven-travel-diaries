import { createClient } from 'redis';
import { logger } from './logger.js';

// Optional: with REDIS_URL set, rate limits and live updates are shared across all server instances.
let client = null;

if (process.env.REDIS_URL) {
  client = createClient({ url: process.env.REDIS_URL });
  client.on('error', (err) => logger.error(`Redis error: ${err.message}`));
  client.connect().catch((err) => logger.error(`Redis connection failed: ${err.message}`));
}

export const redis = client;

export const closeRedis = async () => {
  if (client?.isOpen) await client.quit();
};
