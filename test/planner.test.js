import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startTestApp } from './helpers.js';
import { parseSeason, seasonCheck } from '../utils/season.js';

const realFetch = globalThis.fetch;
let ctx;
let Post;
let Trip;
let Advisory;

// Simulates Groq and records the prompt the server sent.
const fakeGroq = (content) => {
  const prompts = [];
  process.env.GROQ_API_KEY = 'test-key';
  globalThis.fetch = async (url, init) => {
    prompts.push(JSON.parse(init.body).messages[0].content);
    return new Response(
      JSON.stringify({
        id: 't',
        object: 'chat.completion',
        created: 0,
        model: 't',
        choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }],
      }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };
  return prompts;
};

before(async () => {
  ctx = await startTestApp();
  ({ default: Post } = await import('../models/post.model.js'));
  ({ default: Trip } = await import('../models/trip.model.js'));
  ({ default: Advisory } = await import('../models/advisory.model.js'));
  await Post.create({
    userId: 'admin',
    title: 'Gulmarg: Meadow of Flowers',
    slug: 'gulmarg',
    content: '<p>Snow</p>',
    bestSeason: 'December to March',
    permits: 'No permit needed for Indian citizens.',
    waypoints: [
      { name: 'Gondola Phase 1', lat: 34.05, lng: 74.38, day: 1 },
      { name: 'Strawberry Valley', lat: 34.04, lng: 74.39, day: 1 },
    ],
  });
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.GROQ_API_KEY;
});

after(() => ctx.stop());

const completedTrip = async (prices, extra = {}) => {
  const user = await ctx.createUser();
  const trip = await Trip.create({
    userId: user._id,
    shareId: `s${Math.random().toString(36).slice(2, 12)}`,
    title: 'Gulmarg trip',
    destination: 'Gulmarg',
    placeSlug: 'gulmarg',
    days: 3,
    budget: 'Moderate',
    itinerary: '### Day 1',
  });
  const res = await request(ctx.app)
    .post(`/api/trip/${trip._id}/feedback`)
    .set('Cookie', ctx.cookieFor(user))
    .send({ rating: 4, prices, ...extra });
  assert.equal(res.status, 200, res.body.message);
  return user;
};

test('season parser understands common formats and wrap-around seasons', () => {
  assert.deepEqual(parseSeason('October to March'), { from: 9, to: 2 });
  assert.deepEqual(parseSeason('Apr–Jun (summer)'), { from: 3, to: 5 });
  assert.equal(parseSeason('All year round'), null);
  assert.equal(seasonCheck('October to March', '2027-01-10').inSeason, true);
  assert.equal(seasonCheck('October to March', '2027-07-10').inSeason, false);
  assert.equal(seasonCheck('October to March', '2027-07-10').travelMonth, 'July');
  assert.equal(seasonCheck('Year round', '2027-07-10'), null);
});

test('fair prices appear only after enough travelers report them', async () => {
  await completedTrip([{ item: 'pony_ride', amountINR: 800 }]);
  await completedTrip([{ item: 'pony_ride', amountINR: 1000 }]);
  let insights = await request(ctx.app).get('/api/trip/insights?place=gulmarg');
  assert.equal(insights.body.fairPrices.find((p) => p.item === 'pony_ride'), undefined, 'two reports are not enough');

  await completedTrip([{ item: 'pony_ride', amountINR: 1200 }, { item: 'meal', amountINR: 250 }]);
  insights = await request(ctx.app).get('/api/trip/insights?place=gulmarg');
  const pony = insights.body.fairPrices.find((p) => p.item === 'pony_ride');
  assert.deepEqual([pony.reports, pony.low, pony.high, pony.typical], [3, 800, 1200, 1000]);
  assert.equal(pony.label, 'Pony ride');
  assert.equal(insights.body.fairPrices.find((p) => p.item === 'meal'), undefined);
});

test('an extreme price report does not stretch the fair-price range', async () => {
  for (const amount of [1500, 1600, 1700, 1800, 1900, 2000, 2100, 2200, 2300]) {
    await completedTrip([{ item: 'cab_day', amountINR: amount }]);
  }
  await completedTrip([{ item: 'cab_day', amountINR: 25000 }]);
  const insights = await request(ctx.app).get('/api/trip/insights?place=gulmarg');
  const cab = insights.body.fairPrices.find((p) => p.item === 'cab_day');
  assert.equal(cab.reports, 10);
  assert.ok(cab.high <= 2300, `outlier ignored, high was ${cab.high}`);
});

test('price reports are validated', async () => {
  const user = await ctx.createUser();
  const trip = await Trip.create({
    userId: user._id, shareId: 'pricecheck1', title: 't', destination: 'Gulmarg', days: 2, budget: 'Budget', itinerary: 'x',
  });
  const send = (prices) =>
    request(ctx.app).post(`/api/trip/${trip._id}/feedback`).set('Cookie', ctx.cookieFor(user)).send({ rating: 5, prices });
  assert.equal((await send([{ item: 'meal', amountINR: 200 }, { item: 'meal', amountINR: 300 }])).status, 400);
  assert.equal((await send([{ item: 'gold_bar', amountINR: 200 }])).status, 400);
  assert.equal((await send([{ item: 'meal', amountINR: -5 }])).status, 400);
});

test('travel alerts: post, confirm, and see who confirmed and when', async () => {
  const author = await ctx.createUser();
  const other = await ctx.createUser();

  assert.equal((await request(ctx.app).post('/api/advisory').send({ placeSlug: 'gulmarg', category: 'road', message: 'Tangmarg road closed' })).status, 401);
  const unknown = await request(ctx.app)
    .post('/api/advisory')
    .set('Cookie', ctx.cookieFor(author))
    .send({ placeSlug: 'atlantis', category: 'road', message: 'Road closed after the bridge' });
  assert.equal(unknown.status, 400);

  const created = await request(ctx.app)
    .post('/api/advisory')
    .set('Cookie', ctx.cookieFor(author))
    .send({ placeSlug: 'gulmarg', category: 'road', message: 'Tangmarg-Gulmarg road closed after 4pm due to snow clearing' });
  assert.equal(created.status, 201);
  assert.equal(created.body.confirmations, 1);
  const days = (new Date(created.body.expiresAt) - new Date(created.body.lastConfirmedAt)) / 86400000;
  assert.equal(Math.round(days), 7, 'road alerts expire after 7 days unless re-confirmed');

  const confirmed = await request(ctx.app)
    .post(`/api/advisory/${created.body._id}/confirm`)
    .set('Cookie', ctx.cookieFor(other));
  assert.equal(confirmed.body.confirmations, 2);
  assert.equal(confirmed.body.confirmedByMe, true);
  // Confirming twice counts once.
  await request(ctx.app).post(`/api/advisory/${created.body._id}/confirm`).set('Cookie', ctx.cookieFor(other));
  const list = await request(ctx.app).get('/api/advisory?place=gulmarg');
  assert.equal(list.body.find((a) => a._id === created.body._id).confirmations, 2);

  assert.equal(
    (await request(ctx.app).delete(`/api/advisory/${created.body._id}`).set('Cookie', ctx.cookieFor(other))).status,
    403
  );
});

test('stale and disputed alerts disappear on their own', async () => {
  const author = await ctx.createUser();
  const stale = await Advisory.create({
    placeSlug: 'gulmarg', category: 'weather', message: 'Heavy snowfall expected', createdBy: author._id,
    confirmedBy: [author._id], lastConfirmedAt: new Date(Date.now() - 5 * 86400000), expiresAt: new Date(Date.now() - 86400000),
  });
  const res = await request(ctx.app)
    .post('/api/advisory')
    .set('Cookie', ctx.cookieFor(author))
    .send({ placeSlug: 'gulmarg', category: 'scam', message: 'Fake guides at the gondola asking for advance payment' });

  for (let i = 0; i < 3; i += 1) {
    const disputer = await ctx.createUser();
    await request(ctx.app).post(`/api/advisory/${res.body._id}/dispute`).set('Cookie', ctx.cookieFor(disputer));
  }
  const list = await request(ctx.app).get('/api/advisory?place=gulmarg');
  const ids = list.body.map((a) => a._id);
  assert.ok(!ids.includes(String(stale._id)), 'expired alert hidden');
  assert.ok(!ids.includes(res.body._id), 'alert disputed by 3 travelers (more than confirmations) hidden');

  const admin = await ctx.createUser({ isAdmin: true });
  await request(ctx.app).put(`/api/advisory/${res.body._id}/verify`).set('Cookie', ctx.cookieFor(admin));
  const after = await request(ctx.app).get('/api/advisory?place=gulmarg');
  assert.equal(after.body.find((a) => a._id === res.body._id).verifiedByAdmin, true, 'admin can restore it');
});

test('the planner uses traveler type, live alerts, fair prices and season from our data', async () => {
  const author = await ctx.createUser();
  await request(ctx.app)
    .post('/api/advisory')
    .set('Cookie', ctx.cookieFor(author))
    .send({ placeSlug: 'gulmarg', category: 'closure', message: 'Gondola Phase 2 closed for maintenance this week' });

  const prompts = fakeGroq('### Day 1: Gondola Phase 1\nTake it slow.');
  const res = await request(ctx.app).post('/api/ai/plan').send({
    destination: 'Gulmarg',
    days: 2,
    budget: 'Moderate',
    travelers: 'family_elders',
    pace: 'relaxed',
    interests: ['nature'],
    origin: 'Pune',
    startDate: '2027-07-15',
  });
  assert.equal(res.status, 200, res.body.message);
  assert.match(res.body.itinerary, /Gondola/);

  const prompt = prompts[0];
  assert.match(prompt, /elderly parents/);
  assert.match(prompt, /Gondola Phase 2 closed/);
  assert.match(prompt, /Pony ride: ₹800-₹1,200/);
  assert.match(prompt, /OUTSIDE the best season/);
  assert.match(prompt, /Strawberry Valley/);
  assert.match(prompt, /Travelling from Pune/);

  assert.equal(res.body.facts.place.slug, 'gulmarg');
  assert.equal(res.body.facts.season.inSeason, false);
  assert.ok(res.body.facts.advisories.some((a) => /Gondola Phase 2/.test(a.message)));
  assert.ok(res.body.facts.insights.fairPrices.some((p) => p.item === 'pony_ride'));
});

test('the planner is honest when we have no data for a place', async () => {
  const prompts = fakeGroq('### Day 1: Explore');
  const res = await request(ctx.app).post('/api/ai/plan').send({ destination: 'Ziro Valley', days: 2, budget: 'Budget' });
  assert.equal(res.status, 200);
  assert.equal(res.body.facts.place, null);
  assert.match(prompts[0], /No verified data/);
  assert.equal((await request(ctx.app).post('/api/ai/plan').send({ destination: 'Goa', days: 2, budget: 'Budget', travelers: 'aliens' })).status, 400);
});

test('saved trips keep the traveler profile and get a matching checklist', async () => {
  const user = await ctx.createUser();
  const res = await request(ctx.app)
    .post('/api/trip')
    .set('Cookie', ctx.cookieFor(user))
    .send({ destination: 'Gulmarg', days: 3, budget: 'Moderate', itinerary: '### Day 1', travelers: 'family_elders', pace: 'relaxed', startDate: '2027-01-12' });
  assert.equal(res.status, 201, res.body.message);
  assert.equal(res.body.travelers, 'family_elders');
  assert.equal(res.body.placeSlug, 'gulmarg');
  assert.ok(res.body.checklist.some((c) => /medicines for elders/i.test(c.text)));
  assert.equal(res.body.startDate.slice(0, 10), '2027-01-12');
});
