import rateLimit, { ipKeyGenerator } from 'express-rate-limit';
import { RedisStore } from 'rate-limit-redis';
import jwt from 'jsonwebtoken';
import { redis } from '../utils/redis.js';

const MINUTE = 60 * 1000;

// Many Indian mobile users share one carrier IP (CGNAT), so signed-in users are limited per account.
const userOrIpKey = (req) => {
  const token = req.cookies?.access_token;
  if (token) {
    try {
      return `user:${jwt.verify(token, process.env.JWT_SECRET).id}`;
    } catch {
      // fall through to IP
    }
  }
  return `ip:${ipKeyGenerator(req.ip)}`;
};

const createLimiter = (name, { windowMs, max, message, keyGenerator = userOrIpKey }) =>
  rateLimit({
    windowMs,
    limit: Number(process.env[`RATE_LIMIT_${name.toUpperCase()}_MAX`]) || max,
    keyGenerator,
    message: { success: false, message },
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    // A Redis outage must not take the whole site down.
    passOnStoreError: true,
    ...(redis && {
      store: new RedisStore({ prefix: `rl:${name}:`, sendCommand: (...args) => redis.sendCommand(args) }),
    }),
  });

export const apiLimiter = createLimiter('api', {
  windowMs: 15 * MINUTE,
  max: 600,
  message: 'Too many requests. Please take a quick breath and try again shortly.',
});

// Protects paid/free-tier AI quotas from abuse.
export const aiLimiter = createLimiter('ai', {
  windowMs: 5 * MINUTE,
  max: 40,
  message: 'AI assistant is currently busy serving travelers. Please wait a moment before asking again.',
});

// Each discovery writes a new destination page, so it is capped per day.
export const discoverLimiter = createLimiter('discover', {
  windowMs: 24 * 60 * MINUTE,
  max: 15,
  message: 'You have discovered many new places today. Please try again tomorrow.',
});

export const placesLimiter = createLimiter('places', {
  windowMs: 15 * MINUTE,
  max: 20,
  message: 'Too many place searches. Please try again in a few minutes.',
  keyGenerator: (req) => `ip:${ipKeyGenerator(req.ip)}`,
});

// Keyed by IP only: brute-forcing one account from many cookies must still be throttled.
export const authLimiter = createLimiter('auth', {
  windowMs: 15 * MINUTE,
  max: 30,
  message: 'Too many authentication attempts. Please wait 15 minutes before trying again.',
  keyGenerator: (req) => ipKeyGenerator(req.ip),
});

// Keeps partner enquiry counts honest.
export const contactLimiter = createLimiter('contact', {
  windowMs: 10 * MINUTE,
  max: 20,
  message: 'Too many requests. Please try again in a few minutes.',
});

export const messageLimiter = createLimiter('message', {
  windowMs: MINUTE,
  max: 30,
  message: 'You are sending messages too fast. Please slow down.',
});

export const uploadLimiter = createLimiter('upload', {
  windowMs: 60 * MINUTE,
  max: 60,
  message: 'Upload limit reached. Please try again in an hour.',
});

export const writeLimiter = createLimiter('write', {
  windowMs: 10 * MINUTE,
  max: 60,
  message: 'You are posting too fast. Please wait a few minutes.',
});

export const newsletterLimiter = createLimiter('newsletter', {
  windowMs: 60 * MINUTE,
  max: 5,
  message: 'Too many attempts. Please try again later.',
  keyGenerator: (req) => ipKeyGenerator(req.ip),
});
