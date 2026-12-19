import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import mongoose from 'mongoose';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { io as ioClient } from 'socket.io-client';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.FIREBASE_PROJECT_ID = 'travel-diaries-test';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RESEND_API_KEY = 'test-resend-key';
delete process.env.GEMINI_API_KEY;
delete process.env.GROQ_API_KEY;
delete process.env.XAI_API_KEY;

let mongo;
let app;
let User;
let Post;
const sentVerificationEmails = [];
const originalFetch = globalThis.fetch;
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

const authCookie = (user) =>
  `access_token=${jwt.sign({ id: user._id, isAdmin: user.isAdmin }, process.env.JWT_SECRET)}`;

const createUser = (overrides = {}) =>
  User.create({
    username: `user${Math.random().toString(36).slice(2, 10)}`,
    email: `${Math.random().toString(36).slice(2, 10)}@example.com`,
    password: 'hashed',
    emailVerified: true,
    ...overrides,
  });

const samplePost = (overrides = {}) => ({
  userId: 'author',
  title: `Sample ${Math.random()}`,
  slug: `sample-${Math.random().toString(36).slice(2)}`,
  content: '<p>Sample content</p>',
  ...overrides,
});

before(async () => {
  mongo = await MongoMemoryServer.create({ instance: { launchTimeout: 60000 } });
  await mongoose.connect(mongo.getUri());
  ({ default: User } = await import('../models/user.model.js'));
  ({ default: Post } = await import('../models/post.model.js'));
  const { createApp } = await import('../app.js');
  app = createApp();
});

after(async () => {
  globalThis.fetch = originalFetch;
  await mongoose.disconnect();
  await mongo.stop();
});

const verifyAddress = async (email) => {
  const sentEmail = [...sentVerificationEmails].reverse().find((item) => item.to === email);
  assert.ok(sentEmail?.code, 'verification email should contain a 6-digit code');
  return request(app).post('/api/auth/verify-email').send({ email, code: sentEmail.code });
};

test('public seed route is removed and cannot wipe posts', async () => {
  await Post.create(samplePost());
  const before = await Post.countDocuments();
  const res = await request(app).get('/api/post/seed-data');
  assert.equal(res.status, 404);
  assert.equal(await Post.countDocuments(), before);
});

test('sign-up requires a valid email code before password sign-in', async () => {
  await User.deleteMany({});
  const res = await request(app)
    .post('/api/auth/signup')
    .send({ username: 'firstuser', email: 'first@example.com', password: 'secret123' });
  assert.equal(res.status, 201);
  assert.equal(res.headers['set-cookie'], undefined);
  const user = await User.findOne({ email: 'first@example.com' });
  assert.equal(user.isAdmin, false);
  assert.equal(user.emailVerified, false);
  assert.match(user.profilePicture, /api\.dicebear\.com\/9\.x\/adventurer\/svg\?seed=/);
  assert.ok(user.profilePicture.includes(String(user._id)));

  const beforeVerification = await request(app)
    .post('/api/auth/signin')
    .send({ email: user.email, password: 'secret123' });
  assert.equal(beforeVerification.status, 403);
  assert.equal(beforeVerification.headers['set-cookie'], undefined);
  assert.equal((await request(app).get('/api/user/me').set('Cookie', authCookie(user))).status, 401);

  const sentCode = [...sentVerificationEmails].reverse().find((item) => item.to === user.email)?.code;
  assert.match(sentCode || '', /^\d{6}$/);
  const invalidCode = await request(app)
    .post('/api/auth/verify-email')
    .send({ email: user.email, code: sentCode === '000000' ? '000001' : '000000' });
  assert.equal(invalidCode.status, 400);
  const verified = await verifyAddress(user.email);
  assert.equal(verified.status, 200);
  assert.equal((await User.findById(user._id)).emailVerified, true);
  const afterVerification = await request(app)
    .post('/api/auth/signin')
    .send({ email: user.email, password: 'secret123' });
  assert.equal(afterVerification.status, 200);
});

test('sign-in does not reveal whether an email exists', async () => {
  await request(app)
    .post('/api/auth/signup')
    .send({ username: 'signinuser', email: 'signin@example.com', password: 'secret123' });
  assert.equal((await verifyAddress('signin@example.com')).status, 200);

  const wrongPassword = await request(app)
    .post('/api/auth/signin')
    .send({ email: 'signin@example.com', password: 'wrong-password' });
  const unknownEmail = await request(app)
    .post('/api/auth/signin')
    .send({ email: 'nobody@example.com', password: 'wrong-password' });

  assert.equal(wrongPassword.status, 401);
  assert.equal(unknownEmail.status, 401);
  assert.equal(wrongPassword.body.message, unknownEmail.body.message);
});

test('sign-in sets an httpOnly cookie with an expiring JWT', async () => {
  const res = await request(app)
    .post('/api/auth/signin')
    .send({ email: 'signin@example.com', password: 'secret123' });
  assert.equal(res.status, 200);
  assert.equal(res.body.password, undefined);

  const cookie = res.headers['set-cookie'].find((c) => c.startsWith('access_token='));
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Max-Age=604800/);

  const token = decodeURIComponent(cookie.split(';')[0].split('=')[1]);
  const payload = jwt.verify(token, process.env.JWT_SECRET);
  assert.ok(payload.exp - payload.iat === 7 * 24 * 60 * 60);
});

test('sign-in replaces the old shared default avatar with a personal illustrated avatar', async () => {
  const user = await createUser({
    email: 'legacy-avatar@example.com',
    password: await (await import('bcryptjs')).default.hash('secret123', 10),
    profilePicture:
      'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&q=80&w=200',
    emailVerified: true,
  });

  const res = await request(app)
    .post('/api/auth/signin')
    .send({ email: user.email, password: 'secret123' });

  assert.equal(res.status, 200);
  assert.match(res.body.profilePicture, /api\.dicebear\.com\/9\.x\/adventurer\/svg\?seed=/);
  assert.ok(res.body.profilePicture.includes(String(user._id)));
});

test('Google login rejects a bare email and forged tokens', async () => {
  const victim = await createUser({ email: 'victim@example.com', isAdmin: true });

  const bareEmail = await request(app)
    .post('/api/auth/google')
    .send({ email: victim.email, name: 'Attacker' });
  assert.equal(bareEmail.status, 400);
  assert.equal(bareEmail.headers['set-cookie'], undefined);

  const forged = await request(app)
    .post('/api/auth/google')
    .send({ idToken: 'forged.token.value' });
  assert.equal(forged.status, 401);
  assert.equal(forged.headers['set-cookie'], undefined);
});

test('updating another user returns 403 instead of crashing', async () => {
  const me = await createUser();
  const other = await createUser();
  const res = await request(app)
    .put(`/api/user/update/${other._id}`)
    .set('Cookie', authCookie(me))
    .send({ email: 'hijack@example.com' });
  assert.equal(res.status, 403);
});

test('AI place discovery requires login', async () => {
  const res = await request(app).post('/api/ai/discover').send({ placeName: 'Gurez' });
  assert.equal(res.status, 401);
});

test('search treats regex characters literally', async () => {
  await Post.create(samplePost({ title: 'Dal Lake (Srinagar)' }));

  const invalidRegex = await request(app).get('/api/post/getposts').query({ searchTerm: '(' });
  assert.equal(invalidRegex.status, 200);

  const wildcard = await request(app).get('/api/post/getposts').query({ searchTerm: '.*' });
  assert.equal(wildcard.status, 200);
  assert.equal(wildcard.body.posts.length, 0);

  const literal = await request(app).get('/api/post/getposts').query({ searchTerm: '(Srinagar)' });
  assert.equal(literal.body.posts.length, 1);
});

test('destination search ranks exact title matches before newer incidental mentions', async () => {
  const recentDate = new Date('2026-01-01T00:00:00.000Z');
  await Post.create(
    Array.from({ length: 12 }, (_, index) =>
      samplePost({
        title: `Recent route ${index}`,
        slug: `recent-route-${index}-${Math.random().toString(36).slice(2)}`,
        content: '<p>Pune is mentioned as a transit hub.</p>',
        updatedAt: recentDate,
      })
    )
  );
  await Post.create(
    samplePost({
      title: 'Pune City Guide',
      slug: 'pune-city-guide',
      content: '<p>Explore Pune.</p>',
      state: 'Maharashtra',
      updatedAt: new Date('2020-01-01T00:00:00.000Z'),
    })
  );

  const res = await request(app)
    .get('/api/post/getposts')
    .query({ searchTerm: 'Pune', limit: 1 });
  assert.equal(res.status, 200);
  assert.equal(res.body.posts[0].slug, 'pune-city-guide');
});

test('destination search can load other community diaries from a matched state', async () => {
  await Post.create([
    samplePost({ title: 'Gujarat Trip', slug: 'gujarat-trip', state: 'Gujarat' }),
    samplePost({ title: 'Maharashtra Trip', slug: 'maharashtra-trip', state: 'Maharashtra' }),
  ]);

  const res = await request(app)
    .get('/api/post/getposts')
    .query({ state: 'Gujarat', limit: 50 });
  assert.equal(res.status, 200);
  assert.ok(res.body.posts.some((post) => post.slug === 'gujarat-trip'));
  assert.ok(res.body.posts.every((post) => post.state === 'Gujarat'));
});

test('destination search does not return unrelated guides matching only the word valley', async () => {
  await Post.create(
    samplePost({
      title: 'Spiti Valley: Cold Desert Journey',
      slug: 'spiti-valley',
      content: '<p>High-altitude villages and monasteries.</p>',
    })
  );
  await Post.create(
    samplePost({
      title: 'Manali: Adventure in the Valley of Gods',
      slug: 'manali',
      content: '<p>Solang Valley and mountain adventures.</p>',
    })
  );

  const res = await request(app).get('/api/post/getposts').query({ searchTerm: 'Spiti Valley', limit: 50 });
  assert.equal(res.status, 200);
  assert.ok(res.body.posts.some((post) => post.slug === 'spiti-valley'));
  assert.ok(!res.body.posts.some((post) => post.slug === 'manali'));

  const broadSearch = await request(app).get('/api/post/getposts').query({ searchTerm: 'Valley', limit: 50 });
  assert.ok(broadSearch.body.posts.some((post) => post.slug === 'manali'), 'searching only Valley remains broad');
});

test('city-scoped destination search excludes diaries that only mention the city in their content', async () => {
  await Post.create([
    samplePost({
      title: 'Aare Ware Beach: Virgin Coastal Haven of Konkan',
      slug: 'aare-ware-beach',
      content: '<p>Driving from Mumbai to the Konkan coast.</p>',
      state: 'Maharashtra',
    }),
    samplePost({
      title: 'Mumbai City Guide',
      slug: 'mumbai-city-guide',
      content: '<p>Explore Mumbai.</p>',
      state: 'Maharashtra',
    }),
  ]);

  const citySearch = await request(app)
    .get('/api/post/getposts')
    .query({ searchTerm: 'Mumbai', destinationOnly: 'true', limit: 50 });
  assert.equal(citySearch.status, 200);
  assert.deepEqual(citySearch.body.posts.map((post) => post.slug), ['mumbai-city-guide']);

  const broadSearch = await request(app)
    .get('/api/post/getposts')
    .query({ searchTerm: 'Mumbai', limit: 50 });
  assert.ok(broadSearch.body.posts.some((post) => post.slug === 'aare-ware-beach'));
});

test('query operators in filters are ignored', async () => {
  await Post.create(samplePost({ slug: 'only-this-one' }));
  const res = await request(app).get('/api/post/getposts?slug[$ne]=only-this-one&limit=50');
  assert.equal(res.status, 200);
  assert.ok(res.body.posts.some((p) => p.slug === 'only-this-one'), '$ne must not be applied as an operator');
});

test('CORS only allows configured origins', async () => {
  const evil = await request(app).get('/api/user/test').set('Origin', 'https://evil.example');
  assert.equal(evil.headers['access-control-allow-origin'], undefined);

  const allowed = await request(app).get('/api/user/test').set('Origin', 'http://localhost:5173');
  assert.equal(allowed.headers['access-control-allow-origin'], 'http://localhost:5173');
  assert.equal(allowed.headers['access-control-allow-credentials'], 'true');
});

test('unknown API routes return JSON 404', async () => {
  const res = await request(app).get('/api/does-not-exist');
  assert.equal(res.status, 404);
  assert.equal(res.body.success, false);
});

test('socket notifications only reach the authenticated user', async () => {
  const { initSocket, notifyUser } = await import('../socket/socketHandler.js');
  const server = http.createServer(app);
  initSocket(server);
  await new Promise((resolve) => server.listen(0, resolve));
  const url = `http://localhost:${server.address().port}`;

  const owner = await createUser();
  const connect = (cookie) =>
    new Promise((resolve, reject) => {
      const socket = ioClient(url, {
        transports: ['websocket'],
        extraHeaders: cookie ? { cookie } : {},
        forceNew: true,
      });
      socket.on('connect', () => resolve(socket));
      socket.on('connect_error', reject);
    });

  const ownerSocket = await connect(authCookie(owner));
  const attacker = await connect(null);
  const forgedCookie = await connect(`access_token=${jwt.sign({ id: owner._id }, 'wrong-secret')}`);

  const received = { owner: [], attacker: [], forged: [] };
  ownerSocket.on('notification', (d) => received.owner.push(d));
  attacker.on('notification', (d) => received.attacker.push(d));
  forgedCookie.on('notification', (d) => received.forged.push(d));

  // Attempts to join the owner's private rooms must be ignored.
  attacker.emit('joinPost', `user:${owner._id}`);
  attacker.emit('joinPost', ownerSocket.id);
  attacker.emit('registerUser', owner._id.toString());
  await new Promise((r) => setTimeout(r, 200));

  notifyUser(owner._id.toString(), 'notification', { message: 'private' });
  await new Promise((r) => setTimeout(r, 300));

  assert.equal(received.owner.length, 1);
  assert.equal(received.attacker.length, 0);
  assert.equal(received.forged.length, 0);

  [ownerSocket, attacker, forgedCookie].forEach((s) => s.close());
  await new Promise((resolve) => server.close(resolve));
});
