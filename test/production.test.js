import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import fs from 'fs/promises';
import { existsSync } from 'fs';
import path from 'path';
import request from 'supertest';
import { io as ioClient } from 'socket.io-client';
import { startTestApp } from './helpers.js';

let ctx;
let Post;
let Comment;
let Subscriber;
const createdUploads = [];
const hasClientBuild = existsSync(path.resolve('client', 'dist', 'index.html'));

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 0x49, 0x48, 0x44, 0x52]);

before(async () => {
  ctx = await startTestApp();
  ({ default: Post } = await import('../models/post.model.js'));
  ({ default: Comment } = await import('../models/comment.model.js'));
  ({ default: Subscriber } = await import('../models/subscriber.model.js'));
});

after(async () => {
  await Promise.all(createdUploads.map((url) => fs.rm(path.resolve(url.slice(1)), { force: true })));
  await ctx.stop();
});

const createPost = (overrides = {}) =>
  Post.create({
    userId: 'admin',
    title: `Place ${Math.random()}`,
    slug: `place-${Math.random().toString(36).slice(2)}`,
    content: '<p>Nice</p>',
    ...overrides,
  });

test('health and readiness probes respond without hitting rate limits', async () => {
  const health = await request(ctx.app).get('/healthz');
  assert.equal(health.status, 200);
  const ready = await request(ctx.app).get('/readyz');
  assert.equal(ready.status, 200);
  assert.equal(ready.body.status, 'ready');
  assert.equal(health.headers['ratelimit-policy'], undefined);
});

test('missing fingerprinted assets return 404 instead of the SPA HTML fallback', async () => {
  const missingAsset = await request(ctx.app).get('/assets/TripPage-old-build.js');
  assert.equal(missingAsset.status, 404);
  assert.match(missingAsset.headers['content-type'], /^text\/plain/);
  assert.doesNotMatch(missingAsset.text, /<html/i);
});

test('trip pages fall back to the client app when its build is available', { skip: !hasClientBuild && 'client not built' }, async () => {
  const tripPage = await request(ctx.app).get('/trip/vuACNkSd');
  assert.equal(tripPage.status, 200);
  assert.match(tripPage.headers['content-type'], /^text\/html/);
});

test('security headers allow remote images and Firebase sign-in but no inline scripts', async () => {
  const res = await request(ctx.app).get('/api/post/getposts');
  const csp = res.headers['content-security-policy'];
  assert.match(csp, /img-src[^;]*https:/);
  assert.match(csp, /frame-src[^;]*firebaseapp\.com/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
  assert.equal(res.headers['x-powered-by'], undefined);
});

test('API responses are compressed', async () => {
  for (let i = 0; i < 12; i += 1) await createPost({ content: `<p>${'Long description. '.repeat(50)}</p>` });
  const res = await request(ctx.app).get('/api/post/getposts?limit=12').set('Accept-Encoding', 'gzip');
  assert.equal(res.status, 200);
  assert.equal(res.headers['content-encoding'], 'gzip');
});

test('invalid ids return 400 instead of a server error', async () => {
  const admin = await ctx.createUser({ isAdmin: true });
  const res = await request(ctx.app)
    .put('/api/post/updatepost/not-an-id/x')
    .set('Cookie', ctx.cookieFor(admin))
    .send({ title: 'New title' });
  assert.equal(res.status, 400);
  assert.equal(res.body.message, 'Invalid id');

  const list = await request(ctx.app).get('/api/post/getposts?postId=bad');
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.posts, []);
});

test('changing the password signs out other sessions but keeps the current one', async () => {
  const email = `pw-${Date.now()}@example.com`;
  await request(ctx.app).post('/api/auth/signup').send({ username: `pw${Date.now() % 100000}`, email, password: 'first-pass-1' });
  const verificationCode = [...ctx.sentVerificationEmails].reverse().find((mail) => mail.to === email)?.code;
  assert.match(verificationCode || '', /^\d{6}$/);
  const verification = await request(ctx.app).post('/api/auth/verify-email').send({ email, code: verificationCode });
  assert.equal(verification.status, 200);
  const signin = await request(ctx.app).post('/api/auth/signin').send({ email, password: 'first-pass-1' });
  const oldCookie = signin.headers['set-cookie'][0].split(';')[0];

  // Tokens carry second-level timestamps; make sure the change happens in a later second.
  await new Promise((r) => setTimeout(r, 1100));
  const update = await request(ctx.app)
    .put(`/api/user/update/${signin.body._id}`)
    .set('Cookie', oldCookie)
    .send({ password: 'second-pass-2' });
  assert.equal(update.status, 200);
  assert.equal(update.body.password, undefined);
  const newCookie = update.headers['set-cookie'][0].split(';')[0];

  assert.equal((await request(ctx.app).get('/api/user/me').set('Cookie', oldCookie)).status, 401);
  assert.equal((await request(ctx.app).get('/api/user/me').set('Cookie', newCookie)).status, 200);
  const relogin = await request(ctx.app).post('/api/auth/signin').send({ email, password: 'second-pass-2' });
  assert.equal(relogin.status, 200);
});

test('sign-up rejects short passwords', async () => {
  const res = await request(ctx.app)
    .post('/api/auth/signup')
    .send({ username: 'shortpw', email: 'shortpw@example.com', password: 'abc12' });
  assert.equal(res.status, 400);
});

test('comment author name and like counts cannot be forged by the client', async () => {
  const post = await createPost();
  const user = await ctx.createUser();
  const res = await request(ctx.app)
    .post('/api/comment/create')
    .set('Cookie', ctx.cookieFor(user))
    .send({ content: 'Lovely place', postId: String(post._id), userId: String(user._id), numberOfLikes: 999, likes: ['x'] });
  assert.equal(res.status, 200);
  assert.equal(res.body.numberOfLikes, 0);
  assert.deepEqual(res.body.likes, []);
});

test('comments must target a real destination and only accept safe photo links', async () => {
  const user = await ctx.createUser();
  const missing = await request(ctx.app)
    .post('/api/comment/create')
    .set('Cookie', ctx.cookieFor(user))
    .send({ content: 'Hi', postId: '0123456789abcdef01234567', userId: String(user._id) });
  assert.equal(missing.status, 404);

  const post = await createPost();
  const badPhoto = await request(ctx.app)
    .post('/api/comment/create')
    .set('Cookie', ctx.cookieFor(user))
    .send({ content: 'Hi', postId: String(post._id), userId: String(user._id), photoUrl: 'javascript:alert(1)' });
  assert.equal(badPhoto.status, 400);

  const badRating = await request(ctx.app)
    .post('/api/comment/create')
    .set('Cookie', ctx.cookieFor(user))
    .send({ content: 'Hi', postId: String(post._id), userId: String(user._id), rating: 10 });
  assert.equal(badRating.status, 400);
});

test('simultaneous likes are all counted', async () => {
  const post = await createPost();
  const comment = await Comment.create({ content: 'Great', postId: String(post._id), userId: 'someone' });
  const users = await Promise.all(Array.from({ length: 10 }, () => ctx.createUser()));
  await Promise.all(
    users.map((u) => request(ctx.app).put(`/api/comment/likeComment/${comment._id}`).set('Cookie', ctx.cookieFor(u)))
  );
  const saved = await Comment.findById(comment._id).lean();
  assert.equal(saved.numberOfLikes, 10);
  assert.equal(saved.likes.length, 10);

  await request(ctx.app).put(`/api/comment/likeComment/${comment._id}`).set('Cookie', ctx.cookieFor(users[0]));
  assert.equal((await Comment.findById(comment._id).lean()).numberOfLikes, 9);
});

test('direct messages are validated', async () => {
  const sender = await ctx.createUser();
  const receiver = await ctx.createUser();
  const cookie = ctx.cookieFor(sender);

  assert.equal((await request(ctx.app).post(`/api/message/send/${sender._id}`).set('Cookie', cookie).send({ text: 'me' })).status, 400);
  assert.equal(
    (await request(ctx.app).post('/api/message/send/0123456789abcdef01234567').set('Cookie', cookie).send({ text: 'hi' })).status,
    404
  );
  assert.equal(
    (await request(ctx.app).post(`/api/message/send/${receiver._id}`).set('Cookie', cookie).send({ text: 'x'.repeat(2001) })).status,
    400
  );
  assert.equal((await request(ctx.app).post('/api/message/send/not-an-id').set('Cookie', cookie).send({ text: 'hi' })).status, 400);

  const sent = await request(ctx.app).post(`/api/message/send/${receiver._id}`).set('Cookie', cookie).send({ text: 'Hello!' });
  assert.equal(sent.status, 201);
  await request(ctx.app).post(`/api/message/send/${receiver._id}`).set('Cookie', cookie).send({ text: 'Second' });

  const history = await request(ctx.app).get(`/api/message/${sender._id}`).set('Cookie', ctx.cookieFor(receiver));
  assert.deepEqual(history.body.map((m) => m.text), ['Hello!', 'Second']);

  const conversations = await request(ctx.app).get('/api/message/conversations').set('Cookie', cookie);
  assert.equal(conversations.body.length, 1);
});

test('uploads are typed by their content, not their file name', async () => {
  const user = await ctx.createUser();
  const ok = await request(ctx.app)
    .post('/api/upload')
    .set('Cookie', ctx.cookieFor(user))
    .attach('media', PNG, 'holiday.jpg');
  assert.equal(ok.status, 200);
  createdUploads.push(ok.body.url);
  assert.match(ok.body.url, /^\/uploads\/[0-9]+-[a-f0-9]{16}\.png$/);
  assert.equal(ok.body.type, 'image');

  const served = await request(ctx.app).get(ok.body.url);
  assert.equal(served.status, 200);
  assert.equal(served.headers['content-type'], 'image/png');

  const fake = await request(ctx.app)
    .post('/api/upload')
    .set('Cookie', ctx.cookieFor(user))
    .attach('media', Buffer.from('<html><script>alert(1)</script></html>'), 'photo.jpg');
  assert.equal(fake.status, 400);

  const anonymous = await request(ctx.app).post('/api/upload').attach('media', PNG, 'a.png');
  assert.equal(anonymous.status, 401);
});

test('newsletter sign-up is real and does not reveal existing subscribers', async () => {
  const first = await request(ctx.app).post('/api/newsletter/subscribe').send({ email: 'Fan@Example.com' });
  const again = await request(ctx.app).post('/api/newsletter/subscribe').send({ email: 'fan@example.com' });
  assert.equal(first.status, 200);
  assert.deepEqual(first.body, again.body);
  assert.equal(await Subscriber.countDocuments({ email: 'fan@example.com' }), 1);

  const invalid = await request(ctx.app).post('/api/newsletter/subscribe').send({ email: 'not-an-email' });
  assert.equal(invalid.status, 400);

  const user = await ctx.createUser();
  assert.equal((await request(ctx.app).get('/api/newsletter').set('Cookie', ctx.cookieFor(user))).status, 403);
  const admin = await ctx.createUser({ isAdmin: true });
  const list = await request(ctx.app).get('/api/newsletter').set('Cookie', ctx.cookieFor(admin));
  assert.equal(list.body.total, 1);

  // Unsubscribe
  const unsub = await request(ctx.app).post('/api/newsletter/unsubscribe').send({ email: 'fan@example.com' });
  assert.equal(unsub.status, 200);
  assert.equal(await Subscriber.countDocuments({ email: 'fan@example.com', unsubscribedAt: null }), 0);

  // Re-subscribe
  await request(ctx.app).post('/api/newsletter/subscribe').send({ email: 'fan@example.com', name: 'Fan' });
  assert.equal(await Subscriber.countDocuments({ email: 'fan@example.com', unsubscribedAt: null }), 1);
});

test('admin can broadcast newsletter to subscribers', async () => {
  const admin = await ctx.createUser({ isAdmin: true });
  const user = await ctx.createUser();

  // Non-admin rejected
  const nonAdmin = await request(ctx.app)
    .post('/api/newsletter/send')
    .set('Cookie', ctx.cookieFor(user))
    .send({ subject: 'New Adventure', content: 'Explore our latest travel guides!' });
  assert.equal(nonAdmin.status, 403);

  // Validation rejects short content/subject
  const invalid = await request(ctx.app)
    .post('/api/newsletter/send')
    .set('Cookie', ctx.cookieFor(admin))
    .send({ subject: 'Hi', content: 'Short' });
  assert.equal(invalid.status, 400);

  // Successful broadcast to existing subscribers
  const sendRes = await request(ctx.app)
    .post('/api/newsletter/send')
    .set('Cookie', ctx.cookieFor(admin))
    .send({ subject: 'Winter in Manali', content: 'Check out our newly updated comprehensive itinerary for Manali.' });
  assert.equal(sendRes.status, 200);
  assert.equal(sendRes.body.success, true);
  assert.equal(sendRes.body.sentCount >= 1, true);
});

test('link previews are not broken by $ characters in titles', async () => {
  const { renderWithMeta } = await import('../utils/socialMeta.js');
  const html = '<html><head><title>App</title></head><body>BODY</body></html>';
  const out = renderWithMeta(html, { title: "Goa $' $& $` trip", description: 'd' });
  assert.equal(out.split('</head>').length, 2);
  assert.equal(out.split('BODY').length, 2);
  assert.match(out, /<title>Goa \$&#39; \$&amp; \$` trip<\/title>/);

  const withDefaults = renderWithMeta(
    '<html><head><meta property="og:title" content="Site default" /><title>App</title></head></html>',
    { title: 'My trip', description: 'd' }
  );
  assert.equal(withDefaults.match(/og:title/g).length, 1);
  assert.doesNotMatch(withDefaults, /Site default/);
});

test('a malformed socket event does not crash the server', async () => {
  const { initSocket } = await import('../socket/socketHandler.js');
  const server = http.createServer(ctx.app);
  initSocket(server);
  await new Promise((resolve) => server.listen(0, resolve));
  const url = `http://localhost:${server.address().port}`;
  const socket = ioClient(url, { transports: ['websocket'], forceNew: true });
  await new Promise((resolve, reject) => {
    socket.on('connect', resolve);
    socket.on('connect_error', reject);
  });

  socket.emit('typing', null);
  socket.emit('stopTyping', null);
  socket.emit('joinPost', { $gt: '' });
  await new Promise((r) => setTimeout(r, 200));
  assert.equal(socket.connected, true);

  socket.close();
  await new Promise((resolve) => server.close(resolve));
});
