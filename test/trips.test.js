import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import path from 'path';
import request from 'supertest';
import { startTestApp } from './helpers.js';
import { renderWithMeta } from '../utils/socialMeta.js';

let ctx;
let Trip;
let Post;

const plan = (overrides = {}) => ({
  destination: 'Srinagar',
  days: 3,
  budget: 'Moderate',
  itinerary: '### Day 1: Dal Lake\nShikara ride at sunset.',
  ...overrides,
});

before(async () => {
  ctx = await startTestApp();
  ({ default: Trip } = await import('../models/trip.model.js'));
  ({ default: Post } = await import('../models/post.model.js'));
  await Post.create({ userId: 'admin', title: 'Srinagar: Paradise on Earth', slug: 'srinagar', content: '<p>Dal Lake</p>' });
});

after(() => ctx.stop());

test('sitemap always returns the complete XML with HTTP 200', async () => {
  const res = await request(ctx.app)
    .get('/sitemap.xml')
    .set('If-None-Match', '*');

  assert.equal(res.status, 200);
  assert.match(res.headers['content-type'], /application\/xml/);
  assert.match(res.headers['cache-control'], /no-store/);
  assert.equal(res.headers.etag, undefined);
  assert.equal(Number(res.headers['content-length']), Buffer.byteLength(res.text));
  assert.match(res.text, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(res.text, /<loc>https:\/\/traveldiaries\.live\/post\/srinagar<\/loc>/);
});

test('sitemap stays available when post URL lookup fails', async () => {
  const originalFind = Post.find;
  Post.find = () => {
    throw new Error('MongoDB temporarily unavailable');
  };

  try {
    const res = await request(ctx.app).get('/sitemap.xml');
    assert.equal(res.status, 200);
    assert.match(res.headers['content-type'], /application\/xml/);
    assert.match(res.text, /<loc>https:\/\/traveldiaries\.live\/<\/loc>/);
    assert.doesNotMatch(res.text, /\/post\/srinagar/);
  } finally {
    Post.find = originalFind;
  }
});

const saveTrip = async (user, overrides) => {
  const res = await request(ctx.app).post('/api/trip').set('Cookie', ctx.cookieFor(user)).send(plan(overrides));
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body;
};

test('saving a trip requires login and valid input', async () => {
  const anonymous = await request(ctx.app).post('/api/trip').send(plan());
  assert.equal(anonymous.status, 401);

  const user = await ctx.createUser();
  const tooLong = await request(ctx.app).post('/api/trip').set('Cookie', ctx.cookieFor(user)).send(plan({ days: 30 }));
  assert.equal(tooLong.status, 400);
  const badBudget = await request(ctx.app).post('/api/trip').set('Cookie', ctx.cookieFor(user)).send(plan({ budget: 'Free' }));
  assert.equal(badBudget.status, 400);
});

test('saved trip gets a share link, default title and is linked to the destination guide', async () => {
  const user = await ctx.createUser();
  const trip = await saveTrip(user);
  assert.match(trip.shareId, /^[A-Za-z0-9_-]{6,20}$/);
  assert.equal(trip.title, '3 days in Srinagar');
  assert.equal(trip.placeSlug, 'srinagar');
  assert.equal(trip.isPublic, true);
});

test('My Trips lists only my trips, without the full itinerary', async () => {
  const me = await ctx.createUser();
  const other = await ctx.createUser();
  await saveTrip(me, { destination: 'Gulmarg' });
  await saveTrip(other, { destination: 'Pahalgam' });

  const res = await request(ctx.app).get('/api/trip/mine').set('Cookie', ctx.cookieFor(me));
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);
  assert.equal(res.body[0].destination, 'Gulmarg');
  assert.equal(res.body[0].itinerary, undefined);
});

test('public trips are visible to anyone; private trips only to the owner', async () => {
  const owner = await ctx.createUser();
  const stranger = await ctx.createUser();
  const trip = await saveTrip(owner);

  const publicView = await request(ctx.app).get(`/api/trip/s/${trip.shareId}`);
  assert.equal(publicView.status, 200);
  assert.equal(publicView.body.isOwner, false);
  assert.equal(publicView.body.owner.username, owner.username);
  assert.equal(publicView.body.owner.email, undefined);

  await request(ctx.app)
    .patch(`/api/trip/${trip._id}`)
    .set('Cookie', ctx.cookieFor(owner))
    .send({ isPublic: false })
    .expect(200);

  assert.equal((await request(ctx.app).get(`/api/trip/s/${trip.shareId}`)).status, 404);
  assert.equal(
    (await request(ctx.app).get(`/api/trip/s/${trip.shareId}`).set('Cookie', ctx.cookieFor(stranger))).status,
    404
  );
  const ownerView = await request(ctx.app).get(`/api/trip/s/${trip.shareId}`).set('Cookie', ctx.cookieFor(owner));
  assert.equal(ownerView.status, 200);
  assert.equal(ownerView.body.isOwner, true);
});

test('only the owner (or an admin) can edit or delete a trip', async () => {
  const owner = await ctx.createUser();
  const stranger = await ctx.createUser();
  const admin = await ctx.createUser({ isAdmin: true });
  const trip = await saveTrip(owner);

  const edit = await request(ctx.app)
    .patch(`/api/trip/${trip._id}`)
    .set('Cookie', ctx.cookieFor(stranger))
    .send({ title: 'Hijacked' });
  assert.equal(edit.status, 403);

  const del = await request(ctx.app).delete(`/api/trip/${trip._id}`).set('Cookie', ctx.cookieFor(stranger));
  assert.equal(del.status, 403);

  const adminEdit = await request(ctx.app)
    .patch(`/api/trip/${trip._id}`)
    .set('Cookie', ctx.cookieFor(admin))
    .send({ title: 'Kashmir family trip' });
  assert.equal(adminEdit.status, 200);

  const ownerDelete = await request(ctx.app).delete(`/api/trip/${trip._id}`).set('Cookie', ctx.cookieFor(owner));
  assert.equal(ownerDelete.status, 200);
  assert.equal(await Trip.countDocuments({ _id: trip._id }), 0);
});

test('anyone signed in can copy a public trip; private trips cannot be copied', async () => {
  const owner = await ctx.createUser();
  const fan = await ctx.createUser();
  const trip = await saveTrip(owner);

  assert.equal((await request(ctx.app).post(`/api/trip/s/${trip.shareId}/copy`)).status, 401);

  const copy = await request(ctx.app).post(`/api/trip/s/${trip.shareId}/copy`).set('Cookie', ctx.cookieFor(fan));
  assert.equal(copy.status, 201);
  assert.notEqual(copy.body.shareId, trip.shareId);
  assert.equal(copy.body.copiedFrom, trip.shareId);
  assert.equal(String(copy.body.userId), String(fan._id));
  assert.equal((await Trip.findById(trip._id)).copies, 1);

  await Trip.updateOne({ _id: trip._id }, { isPublic: false });
  const privateCopy = await request(ctx.app).post(`/api/trip/s/${trip.shareId}/copy`).set('Cookie', ctx.cookieFor(fan));
  assert.equal(privateCopy.status, 404);
});

test('malformed ids are rejected before reaching the database', async () => {
  const user = await ctx.createUser();
  assert.equal((await request(ctx.app).get('/api/trip/s/$bad!')).status, 400);
  assert.equal((await request(ctx.app).delete('/api/trip/not-an-id').set('Cookie', ctx.cookieFor(user))).status, 400);
});

test("deleting an account removes that user's trips", async () => {
  const user = await ctx.createUser();
  await saveTrip(user);
  await request(ctx.app).delete(`/api/user/delete/${user._id}`).set('Cookie', ctx.cookieFor(user)).expect(200);
  assert.equal(await Trip.countDocuments({ userId: user._id }), 0);
});

test('link preview tags are escaped', () => {
  const html = renderWithMeta(
    '<html><head><title>Old</title><meta name="description" content="Site description"><link rel="canonical" href="https://traveldiaries.live"></head><body></body></html>',
    {
      title: '"><script>alert(1)</script>',
      description: 'Trip',
      image: 'https://example.com/a.jpg',
      url: 'https://example.com/trip/abc',
    }
  );
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.match(html, /<meta property="og:title" content="&quot;&gt;&lt;script&gt;/);
  assert.match(html, /<title>&quot;&gt;&lt;script&gt;/);
  assert.match(html, /<meta name="description" content="Trip">/);
  assert.match(html, /<link rel="canonical" href="https:\/\/example\.com\/trip\/abc">/);
  assert.equal(html.match(/<meta name="description"/g).length, 1);
  assert.equal(html.match(/<link rel="canonical"/g).length, 1);
  assert.doesNotMatch(html, /content="Site description"|href="https:\/\/traveldiaries\.live"/);
});

const hasClientBuild = fs.existsSync(path.resolve('client', 'dist', 'index.html'));

test('destination guide pages use their own canonical and crawlable summary', { skip: !hasClientBuild && 'client not built' }, async () => {
  const post = await Post.create({
    userId: 'admin',
    title: 'Spiti Valley: Cold Desert Journey',
    slug: 'spiti-valley-seo',
    content: '<p>High-altitude villages and <strong>monasteries</strong> in Spiti.</p>',
  });

  const res = await request(ctx.app).get(`/post/${post.slug}?utm_source=test`);
  assert.equal(res.status, 200);
  assert.match(res.text, /<title>Spiti Valley: Cold Desert Journey \| TravelDiaries\.live<\/title>/);
  assert.match(res.text, /<meta name="description" content="High-altitude villages and monasteries in Spiti\.">/);
  assert.match(res.text, /<link rel="canonical" href="http[^"]*\/post\/spiti-valley-seo">/);
  assert.doesNotMatch(res.text, /rel="canonical"[^>]*utm_source/);
  assert.match(res.text, /<article><h1>Spiti Valley: Cold Desert Journey<\/h1><div><p>High-altitude villages and <strong>monasteries<\/strong> in Spiti\.<\/p><\/div>/);
});

test('destination guide initial HTML includes structured travel details and waypoints', { skip: !hasClientBuild && 'client not built' }, async () => {
  const post = await Post.create({
    userId: 'admin',
    title: 'Orchha Travel Guide',
    slug: 'orchha-structured-seo',
    content: '<p>A medieval town beside the Betwa River.</p>',
    state: 'Madhya Pradesh',
    region: 'Central India',
    bestSeason: 'October to March',
    nearestHubs: {
      airport: 'Gwalior Airport (125 km)',
      railway: 'Jhansi Junction (16 km)',
      highway: 'NH-39 from Jhansi',
    },
    budgetINR: { backpacker: 1100, moderate: 2800, luxury: 7500 },
    permits: 'Composite ticket required for the palace complex.',
    highlights: ['Jahangir Mahal', '<script>alert(1)</script>'],
    waypoints: [{
      name: 'Betwa River Chhatris',
      lat: 25.3421,
      lng: 78.645,
      day: 1,
      description: 'Fourteen stone cenotaphs beside the river.',
      distanceKm: 2,
      transport: 'Walk',
      timing: '9:00 AM to 6:00 PM',
      entryFee: 'Included in composite ticket',
      tip: 'Visit at sunset.',
    }],
  });

  const res = await request(ctx.app).get(`/post/${post.slug}`);
  assert.equal(res.status, 200);
  const articleHtml = res.text.match(/<article>([\s\S]*?)<\/article>/)?.[1];
  assert.ok(articleHtml, 'the initial HTML includes a crawlable article');
  for (const detail of [
    'Madhya Pradesh',
    'October to March',
    'Gwalior Airport (125 km)',
    'Jhansi Junction (16 km)',
    'INR 2800 per person',
    'Jahangir Mahal',
    '&lt;script&gt;alert(1)&lt;/script&gt;',
    'Betwa River Chhatris',
    'Fourteen stone cenotaphs beside the river.',
    'Visit at sunset.',
  ]) {
    assert.ok(articleHtml.includes(detail), `initial article HTML contains ${detail}`);
  }
  assert.doesNotMatch(articleHtml, /<script|onerror=|javascript:/i);
});

test('server-rendered blog content is sanitized before appearing in the initial HTML', { skip: !hasClientBuild && 'client not built' }, async () => {
  const post = await Post.create({
    userId: 'admin',
    title: 'Safe HTML Test',
    slug: 'safe-html-test',
    content: '<p>Readable <em>travel guide</em></p><script>alert(1)</script><img src=x onerror="alert(2)"><a href="javascript:alert(3)">unsafe link</a>',
  });

  const res = await request(ctx.app).get(`/post/${post.slug}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /<p>Readable <em>travel guide<\/em><\/p>/);
  assert.match(res.text, /unsafe link/);
  const articleHtml = res.text.match(/<article>([\s\S]*?)<\/article>/)?.[1];
  assert.ok(articleHtml, 'the initial HTML includes a crawlable article');
  assert.doesNotMatch(articleHtml, /<script|onerror=|javascript:|<img/i);
});

test('shared trip links serve preview tags for WhatsApp', { skip: !hasClientBuild && 'client not built' }, async () => {
  const owner = await ctx.createUser();
  const trip = await Trip.create({
    userId: owner._id,
    shareId: 'kashmir-parent-test',
    title: 'Kashmir with parents',
    destination: 'Srinagar',
    days: 3,
    budget: 'Moderate',
    itinerary: '### Day 1: Dal Lake\nShikara ride at sunset.',
    isPublic: true,
    isTourPackage: true,
    stops: [{
      placeId: 'dal-lake',
      name: 'Dal Lake',
      address: 'Srinagar',
      type: 'Lake',
      lat: 34.0837,
      lon: 74.7973,
      description: 'A lake in Srinagar.',
      sourceUrl: 'https://en.wikipedia.org/wiki/Dal_Lake',
      descriptionSource: 'Wikipedia',
      imageUrl: 'https://upload.wikimedia.org/wikipedia/commons/test.jpg',
      imageSourceUrl: 'https://commons.wikimedia.org/wiki/File:Dal_Lake.jpg',
    }],
  });

  const res = await request(ctx.app).get(`/trip/${trip.shareId}`);
  assert.equal(res.status, 200);
  assert.match(res.text, /<meta property="og:title" content="Kashmir with parents \| (Travel Diaries|TravelDiaries\.live)">/);
  assert.match(res.text, /og:description" content="3-day moderate trip plan for Srinagar, including 1 selected place/);
  assert.match(res.text, new RegExp(`<link rel="canonical" href="http[^"]*/trip/kashmir-with-parents/${trip.shareId}">`));
  assert.match(res.text, /<h2>Places in this trip<\/h2>/);
  assert.match(res.text, /Dal Lake/);
  assert.match(res.text, /<h2>Day-by-day itinerary<\/h2>/);
  assert.match(res.text, /https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/test\.jpg/);
  assert.match(res.text, /https:\/\/commons\.wikimedia\.org\/wiki\/File:Dal_Lake\.jpg/);
  const sitemap = await request(ctx.app).get('/sitemap.xml');
  assert.match(sitemap.text, new RegExp(`<loc>https[^<]*/trip/kashmir-with-parents/${trip.shareId}</loc>`));

  await Trip.updateOne({ _id: trip._id }, { isPublic: false });
  const privateTrip = await request(ctx.app).get(`/trip/${trip.shareId}`);
  assert.equal(privateTrip.status, 200);
  assert.ok(!privateTrip.text.includes('Kashmir with parents'), 'private trips must not leak in previews');
});
