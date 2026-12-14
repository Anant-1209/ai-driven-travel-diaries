import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';

export const startTestApp = async () => {
  Object.assign(process.env, {
    NODE_ENV: 'test',
    JWT_SECRET: 'test-secret',
    FIREBASE_PROJECT_ID: 'travel-diaries-test',
    CLIENT_URL: 'http://localhost:5173',
    RESEND_API_KEY: 'test-resend-key',
  });
  for (const key of ['GEMINI_API_KEY', 'GROQ_API_KEY', 'XAI_API_KEY']) delete process.env[key];

  const originalFetch = globalThis.fetch;
  const sentVerificationEmails = [];
  globalThis.fetch = async (input, init) => {
    if (String(input).startsWith('https://api.resend.com/emails')) {
      if (String(input) === 'https://api.resend.com/emails') {
        const payload = JSON.parse(init.body);
        if (payload.subject === 'Your Travel Diaries verification code') {
          sentVerificationEmails.push({
            to: payload.to[0],
            code: payload.html.match(/font-size:30px[^>]*>(\d{6})<\/p>/)?.[1],
          });
        }
      }
      return new Response(null, { status: 200 });
    }
    return originalFetch(input, init);
  };

  const mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongo.getUri());
  const { createApp } = await import('../app.js');
  const { default: User } = await import('../models/user.model.js');

  let counter = 0;
  const createUser = (overrides = {}) => {
    counter += 1;
    return User.create({
      username: `traveler${counter}${Date.now() % 100000}`,
      email: `traveler${counter}-${Date.now()}@example.com`,
      password: 'hashed',
      emailVerified: true,
      ...overrides,
    });
  };

  const cookieFor = (user) =>
    `access_token=${jwt.sign({ id: user._id, isAdmin: user.isAdmin }, process.env.JWT_SECRET)}`;

  const stop = async () => {
    globalThis.fetch = originalFetch;
    await mongoose.disconnect();
    await mongo.stop();
  };

  return { app: createApp(), createUser, cookieFor, sentVerificationEmails, stop };
};
