import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret';
process.env.FIREBASE_PROJECT_ID = 'travel-diaries-test';

const originalGeoapifyKey = process.env.GEOAPIFY_API_KEY;
let harnessFetch;
let app;
let ctx;
let Trip;

before(async () => {
  delete process.env.GEOAPIFY_API_KEY;
  const { startTestApp } = await import('./helpers.js');
  ctx = await startTestApp();
  app = ctx.app;
  harnessFetch = globalThis.fetch;
  ({ default: Trip } = await import('../models/trip.model.js'));
});

afterEach(() => {
  globalThis.fetch = harnessFetch;
  delete process.env.GEOAPIFY_API_KEY;
  delete process.env.GROQ_API_KEY;
});

after(async () => {
  await ctx.stop();
  if (originalGeoapifyKey === undefined) delete process.env.GEOAPIFY_API_KEY;
  else process.env.GEOAPIFY_API_KEY = originalGeoapifyKey;
});

const stops = [
  {
    placeId: 'dwarka-temple',
    name: 'Dwarkadhish Temple',
    address: 'Dwarka, Gujarat',
    type: 'Place Of Worship',
    lat: 22.2376,
    lon: 68.9674,
    description: 'A historic Hindu temple.',
    sourceUrl: 'https://en.wikipedia.org/wiki/Dwarkadhish_Temple',
    descriptionSource: 'Wikipedia',
    imageUrl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/test.jpg',
    imageSourceUrl: 'https://commons.wikimedia.org/wiki/File:Dwarkadhish_Temple.jpg',
  },
  {
    placeId: 'nageshwar-temple',
    name: 'Nageshwar Jyotirlinga',
    address: 'Near Dwarka, Gujarat',
    type: 'Place Of Worship',
    lat: 22.336,
    lon: 68.967,
    description: null,
    sourceUrl: null,
    descriptionSource: null,
  },
];

test('creating a community tour package requires sign-in and at least two valid stops', async () => {
  const anonymous = await request(app).post('/api/trip/package').send({
    destination: 'Dwarka',
    days: 3,
    budget: 'Moderate',
    stops,
  });
  assert.equal(anonymous.status, 401);

  const user = await ctx.createUser();
  const invalid = await request(app)
    .post('/api/trip/package')
    .set('Cookie', ctx.cookieFor(user))
    .send({ destination: 'Dwarka', days: 3, budget: 'Moderate', stops: stops.slice(0, 1) });
  assert.equal(invalid.status, 400);

  const duplicate = await request(app)
    .post('/api/trip/package')
    .set('Cookie', ctx.cookieFor(user))
    .send({ destination: 'Dwarka', days: 3, budget: 'Moderate', stops: [stops[0], stops[0]] });
  assert.equal(duplicate.status, 400);
});

test('a generated tour package stores selected stops and route metrics, then appears in destination search', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
  process.env.GROQ_API_KEY = 'test-groq-key';
  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.startsWith('https://api.geoapify.com/v1/geocode/search')) {
      return new Response(JSON.stringify({
        results: [{ place_id: 'dwarka-area', lat: 22.2442, lon: 68.9685 }],
      }), { status: 200 });
    }
    if (url.startsWith('https://api.geoapify.com/v1/routing')) {
      const requestUrl = new URL(url);
      assert.equal(requestUrl.searchParams.get('mode'), 'drive');
      assert.equal(requestUrl.searchParams.get('waypoints').split('|').length, 3);
      return new Response(JSON.stringify({
        results: [{ distance: 54321, time: 6400 }],
      }), { status: 200 });
    }
    if (url.startsWith('https://api.groq.com/')) {
      return new Response(JSON.stringify({
        choices: [{ message: { content: '### Day 1: Dwarka\nVisit the selected temples in order.' } }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected external request to ${new URL(url).origin}`);
  };

  const user = await ctx.createUser();
  const created = await request(app)
    .post('/api/trip/package')
    .set('Cookie', ctx.cookieFor(user))
    .send({ destination: 'Dwarka, Gujarat', days: 3, budget: 'Moderate', stops });

  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.isTourPackage, true);
  assert.equal(created.body.isPublic, true);
  assert.equal(created.body.stops.length, 2);
  assert.equal(created.body.routeDistanceKm, 54.3);
  assert.equal(created.body.routeDurationMinutes, 107);
  assert.equal(created.body.stops[0].imageUrl, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/test.jpg');
  assert.match(created.body.itinerary, /Day 1/);

  const byDestination = await request(app).get('/api/trip/packages?destination=Dwarka');
  assert.equal(byDestination.status, 200);
  assert.equal(byDestination.body.length, 1);
  assert.equal(byDestination.body[0].shareId, created.body.shareId);
  assert.equal(byDestination.body[0].creator, user.username);
  assert.equal(byDestination.body[0].stops.some((stop) => stop.name === 'Nageshwar Jyotirlinga'), true);

  const byIncludedStop = await request(app).get('/api/trip/packages?destination=Nageshwar%20Jyotirlinga');
  assert.equal(byIncludedStop.status, 200);
  assert.equal(byIncludedStop.body.length, 1);

  const shared = await request(app).get(`/api/trip/s/${created.body.shareId}`);
  assert.equal(shared.status, 200);
  assert.equal(shared.body.isTourPackage, true);
  assert.equal(shared.body.stops[0].name, 'Dwarkadhish Temple');
  assert.equal(await Trip.countDocuments({ isTourPackage: true }), 1);

  const fan = await ctx.createUser();
  const copy = await request(app)
    .post(`/api/trip/s/${created.body.shareId}/copy`)
    .set('Cookie', ctx.cookieFor(fan));
  assert.equal(copy.status, 201);
  assert.equal(copy.body.isTourPackage, false);
  assert.equal(copy.body.stops.length, 2);
  assert.equal(copy.body.routeDistanceKm, 54.3);
  assert.equal((await request(app).get('/api/trip/packages?destination=Dwarka')).body.length, 1);
});

test('a tour package remains creatable when selected places have no continuous driving route', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
  process.env.GROQ_API_KEY = 'test-groq-key';
  let itineraryPrompt = '';
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input);
    if (url.startsWith('https://api.geoapify.com/v1/geocode/search')) {
      return new Response(JSON.stringify({
        results: [{ place_id: 'dwarka-area', lat: 22.2442, lon: 68.9685 }],
      }), { status: 200 });
    }
    if (url.startsWith('https://api.geoapify.com/v1/routing')) {
      return new Response(JSON.stringify({
        statusCode: 400,
        message: 'No path could be found for input',
      }), { status: 400 });
    }
    if (url.startsWith('https://api.groq.com/')) {
      itineraryPrompt = JSON.parse(init.body).messages[0].content;
      return new Response(JSON.stringify({
        choices: [{ message: { content: '### Day 1: Dwarka\nConfirm local transport between stops.' } }],
      }), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    throw new Error(`Unexpected external request to ${new URL(url).origin}`);
  };

  const user = await ctx.createUser();
  const created = await request(app)
    .post('/api/trip/package')
    .set('Cookie', ctx.cookieFor(user))
    .send({ destination: 'Dwarka, Gujarat', days: 3, budget: 'Moderate', stops });

  assert.equal(created.status, 201, JSON.stringify(created.body));
  assert.equal(created.body.routeDistanceKm, null);
  assert.equal(created.body.routeDurationMinutes, null);
  assert.match(itineraryPrompt, /suggested visit window and approximate time on site/);
  assert.match(itineraryPrompt, /brief 1-2 sentence overview/);
  assert.match(itineraryPrompt, /compact "Before you go" checklist/);
  assert.doesNotMatch(itineraryPrompt, /No continuous driving route is available/);
  assert.doesNotMatch(itineraryPrompt, /estimatedDrivingRoute/);
});

test('only the package owner can refresh a saved itinerary with the detailed schedule prompt', async () => {
  process.env.GROQ_API_KEY = 'test-groq-key';
  let itineraryPrompt = '';
  globalThis.fetch = async (input, init = {}) => {
    assert.ok(String(input).startsWith('https://api.groq.com/'));
    itineraryPrompt = JSON.parse(init.body).messages[0].content;
    return new Response(JSON.stringify({
      choices: [{
        message: {
          content: '### Day 1: Temples and coast\nA relaxed start around Dwarka.\n\n**Morning · 9:00–11:00 (suggested): Dwarkadhish Temple**\nExplore the temple; verify visiting hours locally.',
        },
      }],
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  };

  const owner = await ctx.createUser();
  const otherUser = await ctx.createUser();
  const trip = await Trip.create({
    userId: owner._id,
    shareId: `refresh${Date.now().toString(36)}`,
    title: 'Dwarka Coast',
    destination: 'Dwarka',
    days: 2,
    budget: 'Moderate',
    itinerary: '### Day 1\nOld generic schedule.',
    isPublic: true,
    isTourPackage: true,
    stops,
  });

  const forbidden = await request(app)
    .post(`/api/trip/${trip._id}/regenerate-itinerary`)
    .set('Cookie', ctx.cookieFor(otherUser));
  assert.equal(forbidden.status, 403);

  const refreshed = await request(app)
    .post(`/api/trip/${trip._id}/regenerate-itinerary`)
    .set('Cookie', ctx.cookieFor(owner));

  assert.equal(refreshed.status, 200, JSON.stringify(refreshed.body));
  assert.match(refreshed.body.itinerary, /9:00–11:00/);
  assert.match(itineraryPrompt, /suggested visit window and approximate time on site/);
  assert.match(itineraryPrompt, /A historic Hindu temple\./);
  assert.doesNotMatch(itineraryPrompt, /No continuous driving route is available/);
  assert.equal((await Trip.findById(trip._id)).itinerary, refreshed.body.itinerary);
});

test('tour package search excludes private packages and personal trips', async () => {
  const user = await ctx.createUser();
  const packagePrefix = `pkg-${Date.now().toString(36)}`;
  const base = {
    userId: user._id,
    shareId: packagePrefix,
    title: 'Diu island circuit',
    destination: 'Diu, Gujarat',
    days: 2,
    budget: 'Budget',
    itinerary: 'Day one',
    stops: [],
  };
  await Trip.create({ ...base, shareId: `${packagePrefix}pub`, isTourPackage: true });
  await Trip.create({ ...base, shareId: `${packagePrefix}priv`, isTourPackage: true, isPublic: false });
  await Trip.create({ ...base, shareId: `${packagePrefix}personal`, isTourPackage: false });

  const res = await request(app).get('/api/trip/packages?destination=Diu');
  assert.equal(res.status, 200);
  assert.equal(res.body.length, 1);
  assert.equal(res.body[0].destination, 'Diu, Gujarat');
});
