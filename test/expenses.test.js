import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startTestApp } from './helpers.js';
import { computeSettlement } from '../services/expense.service.js';

let ctx;
let Post;
let Trip;

before(async () => {
  ctx = await startTestApp();
  ({ default: Post } = await import('../models/post.model.js'));
  ({ default: Trip } = await import('../models/trip.model.js'));
  await Post.create({ userId: 'admin', title: 'Pahalgam: Valley of Shepherds', slug: 'pahalgam', content: '<p>Valley</p>' });
});

after(() => ctx.stop());

const newTrip = async () => {
  const owner = await ctx.createUser();
  const res = await request(ctx.app)
    .post('/api/trip')
    .set('Cookie', ctx.cookieFor(owner))
    .send({ destination: 'Pahalgam', days: 3, budget: 'Moderate', itinerary: '### Day 1' });
  return { owner, trip: res.body, cookie: ctx.cookieFor(owner) };
};

test('settlement uses the fewest payments and shares always add up', () => {
  const result = computeSettlement(
    ['Asha', 'Bilal', 'Chetan'],
    [
      { amountINR: 3000, paidBy: 'Asha', splitAmong: ['Asha', 'Bilal', 'Chetan'] },
      { amountINR: 600, paidBy: 'Bilal', splitAmong: ['Asha', 'Bilal', 'Chetan'] },
    ]
  );
  assert.equal(result.totalINR, 3600);
  assert.deepEqual(
    result.transfers.sort((a, b) => b.amountINR - a.amountINR),
    [
      { from: 'Chetan', to: 'Asha', amountINR: 1200 },
      { from: 'Bilal', to: 'Asha', amountINR: 600 },
    ]
  );

  const odd = computeSettlement(['A', 'B', 'C'], [{ amountINR: 100, paidBy: 'A', splitAmong: ['A', 'B', 'C'] }]);
  const shares = odd.people.map((p) => p.shareINR);
  assert.equal(Math.round(shares.reduce((s, x) => s + x, 0) * 100), 10000, 'no paisa lost');
  assert.equal(odd.people.reduce((s, p) => s + Math.round(p.balanceINR * 100), 0), 0);
});

test('group expenses: add people, log costs and see who owes whom', async () => {
  const { trip, cookie } = await newTrip();
  const members = await request(ctx.app)
    .put(`/api/trip/${trip._id}/members`)
    .set('Cookie', cookie)
    .send({ members: ['Asha', 'Bilal', ' Asha ', 'Chetan'] });
  assert.equal(members.status, 200);
  assert.deepEqual(members.body.members, ['Asha', 'Bilal', 'Chetan'], 'trimmed and de-duplicated');

  const stay = await request(ctx.app)
    .post(`/api/trip/${trip._id}/expenses`)
    .set('Cookie', cookie)
    .send({ item: 'stay_night', amountINR: 4500, paidBy: 'Asha' });
  assert.equal(stay.status, 201);
  const pony = await request(ctx.app)
    .post(`/api/trip/${trip._id}/expenses`)
    .set('Cookie', cookie)
    .send({ item: 'pony_ride', label: 'Baisaran ponies', amountINR: 2000, paidBy: 'Bilal', splitAmong: ['Bilal', 'Chetan'] });
  assert.equal(pony.body.settlement.totalINR, 6500);
  const chetan = pony.body.settlement.people.find((p) => p.name === 'Chetan');
  assert.equal(chetan.shareINR, 2500);
  assert.equal(chetan.balanceINR, -2500);

  const stranger = await request(ctx.app)
    .post(`/api/trip/${trip._id}/expenses`)
    .set('Cookie', cookie)
    .send({ item: 'meal', amountINR: 300, paidBy: 'Dev' });
  assert.equal(stranger.status, 400);

  const removeBilal = await request(ctx.app)
    .put(`/api/trip/${trip._id}/members`)
    .set('Cookie', cookie)
    .send({ members: ['Asha', 'Chetan'] });
  assert.equal(removeBilal.status, 400, 'cannot drop someone who still has expenses');

  const ponyId = pony.body.expenses.find((e) => e.item === 'pony_ride')._id;
  const afterDelete = await request(ctx.app).delete(`/api/trip/${trip._id}/expenses/${ponyId}`).set('Cookie', cookie);
  assert.equal(afterDelete.body.settlement.totalINR, 4500);
});

test('expenses are private to the trip owner', async () => {
  const { trip, cookie } = await newTrip();
  await request(ctx.app).put(`/api/trip/${trip._id}/members`).set('Cookie', cookie).send({ members: ['Me'] });
  await request(ctx.app)
    .post(`/api/trip/${trip._id}/expenses`)
    .set('Cookie', cookie)
    .send({ item: 'meal', amountINR: 400, paidBy: 'Me' });

  const other = await ctx.createUser();
  assert.equal((await request(ctx.app).get(`/api/trip/${trip._id}/expenses`).set('Cookie', ctx.cookieFor(other))).status, 403);
  assert.equal((await request(ctx.app).get(`/api/trip/${trip._id}/expenses`)).status, 401);

  const shared = await request(ctx.app).get(`/api/trip/s/${trip.shareId}`);
  assert.equal(shared.status, 200);
  assert.equal(shared.body.expenses, undefined);
  assert.equal(shared.body.members, undefined);

  const copy = await request(ctx.app).post(`/api/trip/s/${trip.shareId}/copy`).set('Cookie', ctx.cookieFor(other));
  assert.deepEqual((await Trip.findById(copy.body._id).lean()).expenses, [], 'copies start without expenses');
});

test('"am I being overcharged?" compares a quote with what travelers paid', async () => {
  for (const amount of [800, 1000, 1200]) {
    const user = await ctx.createUser();
    const trip = await Trip.create({
      userId: user._id, shareId: `p${Math.random().toString(36).slice(2, 12)}`, title: 't', destination: 'Pahalgam',
      placeSlug: 'pahalgam', days: 2, budget: 'Budget', itinerary: 'x',
    });
    await request(ctx.app)
      .post(`/api/trip/${trip._id}/feedback`)
      .set('Cookie', ctx.cookieFor(user))
      .send({ rating: 4, prices: [{ item: 'pony_ride', amountINR: amount }] });
  }
  const check = (item, amount) => request(ctx.app).get(`/api/trip/price-check?place=pahalgam&item=${item}&amount=${amount}`);

  const high = await check('pony_ride', 3000);
  assert.equal(high.body.verdict, 'high');
  assert.match(high.body.message, /200% above/);
  assert.equal((await check('pony_ride', 1100)).body.verdict, 'fair');
  assert.equal((await check('pony_ride', 300)).body.verdict, 'low');
  assert.equal((await check('shikara_hour', 500)).body.verdict, 'unknown');
  assert.equal((await check('pony_ride', -1)).status, 400);
});
