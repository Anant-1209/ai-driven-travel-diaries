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

before(async () => {
  delete process.env.GEOAPIFY_API_KEY;
  const { startTestApp } = await import('./helpers.js');
  ctx = await startTestApp();
  app = ctx.app;
  harnessFetch = globalThis.fetch;
});

afterEach(() => {
  globalThis.fetch = harnessFetch;
  delete process.env.GEOAPIFY_API_KEY;
});

after(async () => {
  await ctx.stop();
  if (originalGeoapifyKey === undefined) delete process.env.GEOAPIFY_API_KEY;
  else process.env.GEOAPIFY_API_KEY = originalGeoapifyKey;
});

test('places discovery requires a server-side Geoapify API key', async () => {
  const res = await request(app)
    .post('/api/places/discover')
    .send({ destination: 'Ahmedabad', interests: ['spiritual'] });

  assert.equal(res.status, 503);
  assert.match(res.body.message, /GEOAPIFY_API_KEY/);
  assert.equal(res.body.places, undefined);
});

test('places discovery validates destination and ignores the retired interest filter', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    return new Response(JSON.stringify({ results: [] }), { status: 200 });
  };

  const emptyDestination = await request(app).post('/api/places/discover').send({ destination: ' ' });
  const shortDestination = await request(app)
    .post('/api/places/discover')
    .send({ destination: 'x', interests: ['nature', 'heritage', 'food', 'spiritual'] });

  assert.equal(emptyDestination.status, 400);
  assert.equal(shortDestination.status, 400);
  assert.equal(fetchCalls, 0);
});

test('places discovery queries broad category coverage, deduplicates results, and prioritizes named landmarks', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
  const requests = [];
  globalThis.fetch = async (input, init = {}) => {
    requests.push({ url: new URL(String(input)), init });
    if (String(input).startsWith('https://api.geoapify.com/v1/geocode/search')) {
      return new Response(JSON.stringify({
        results: [{ place_id: 'area-pune', lat: 18.52, lon: 73.85 }],
      }), { status: 200 });
    }
    if (JSON.parse(init.body).categories.includes('public_transport.train')) {
      return new Response(JSON.stringify({
        features: [{
          properties: {
            place_id: 'pune-station',
            name: 'Pune',
            formatted: 'Pune Railway Station, Pune',
            categories: ['public_transport', 'public_transport.train'],
            lat: 18.5289,
            lon: 73.8744,
          },
        }],
      }), { status: 200 });
    }

    const features = [
        {
          properties: {
            place_id: `shaniwar-fort-${'x'.repeat(220)}`,
            name: 'Shaniwar Wada',
            formatted: 'Shaniwar Wada, Pune',
            categories: ['tourism', 'tourism.sights', 'tourism.sights.fort'],
            rank: { popularity: 0.8 },
            lat: 18.5196,
            lon: 73.8553,
          },
        },
        {
          properties: {
            place_id: 'shaniwar-castle',
            name: 'Shaniwar Wada',
            formatted: 'Shaniwar Wada, Pune',
            categories: ['building', 'building.historic', 'tourism', 'tourism.sights', 'tourism.sights.castle'],
            rank: { popularity: 0.8 },
            lat: 18.5196,
            lon: 73.8553,
          },
        },
        ...Array.from({ length: 20 }, (_, index) => ({
          properties: {
            place_id: `statue-${index}`,
            name: `Tourist statue ${index}`,
            formatted: `Pune, Maharashtra, India`,
            categories: ['tourism', 'tourism.sights'],
            rank: { popularity: 0.5 - index * 0.01 },
            lat: 18.52 + index * 0.001,
            lon: 73.85,
          },
        })),
        {
          properties: {
            place_id: 'dagdusheth-1',
            name: 'Shreemant Dagdusheth Halwai Ganpati Mandir',
            formatted: 'Shivaji Road, Pune, Maharashtra, India',
            categories: ['religion', 'religion.place_of_worship', 'religion.place_of_worship.hinduism'],
            rank: { popularity: 0.9 },
            lat: 18.5164,
            lon: 73.8561,
          },
        },
        {
          properties: {
            place_id: 'nageswara-1',
            name: 'Nageswara',
            formatted: 'Nageswara, Dwarka',
            categories: ['tourism', 'tourism.sights', 'tourism.sights.archaeological_site'],
            rank: { popularity: 0.7 },
            lat: 18.52,
            lon: 73.84,
          },
        },
        {
          properties: {
            place_id: 'invalid-name',
            name: { value: 'Not a valid name' },
            categories: ['tourism', 'tourism.sights'],
          },
        },
        {
          properties: {
            place_id: 'generic-lake',
            name: 'Generic City Lake',
            categories: ['natural', 'natural.water', 'natural.water.inland'],
            lat: 18.53,
            lon: 73.85,
          },
        },
        {
          properties: {
            place_id: 'local-shrine',
            name: 'Raste Wada Datta Mandir',
            categories: ['building', 'building.place_of_worship', 'religion.place_of_worship'],
            lat: 18.53,
            lon: 73.85,
          },
        },
        {
          properties: {
            place_id: 'generic-ganpati',
            name: 'Ganpati Mandir',
            categories: ['building', 'building.place_of_worship', 'religion.place_of_worship'],
            lat: 18.53,
            lon: 73.85,
          },
        },
        {
          properties: {
            place_id: 'unrelated-nageshwar-lake',
            name: 'Nageshwar Talav',
            categories: ['natural', 'natural.water', 'natural.water.inland'],
            lat: 18.53,
            lon: 73.85,
          },
        },
        {
          properties: {
            place_id: 'unrelated-nageshwar-shrine',
            name: 'Shri Shanidev Mandir Nageshwar',
            categories: ['building', 'building.place_of_worship', 'religion.place_of_worship'],
            lat: 18.53,
            lon: 73.85,
          },
        },
      ];
    return new Response(JSON.stringify({ features }), { status: 200 });
  };

  const res = await request(app)
    .post('/api/places/discover')
    .send({ destination: 'Pune' });

  assert.equal(res.status, 200);
  assert.equal(requests.length, 3);
  assert.equal(requests[0].url.origin + requests[0].url.pathname, 'https://api.geoapify.com/v1/geocode/search');
  assert.equal(requests[0].url.searchParams.get('text'), 'Pune');
  assert.equal(requests[0].url.searchParams.get('apiKey'), 'test-geoapify-key');
  assert.equal(requests[1].url.origin + requests[1].url.pathname, 'https://api.geoapify.com/v2/places');
  assert.equal(requests[1].init.headers['x-api-key'], 'test-geoapify-key');
  assert.deepEqual(JSON.parse(requests[1].init.body), {
    categories: [
      'tourism.attraction',
      'tourism.sights',
      'religion.place_of_worship',
      'natural',
      'leisure.park',
    ],
    filter: { type: 'circle', lon: 73.85, lat: 18.52, radius: 50000 },
    limit: 500,
    lang: 'en',
  });
  assert.deepEqual(JSON.parse(requests[2].init.body).categories, ['public_transport.train']);
  assert.equal(JSON.parse(requests[2].init.body).limit, 500);
  assert.equal(res.body.places.length, 12);
  assert.equal(res.body.places.filter((place) => place.name === 'Shaniwar Wada').length, 1);
  assert.ok(res.body.places.some((place) => place.name === 'Shreemant Dagdusheth Halwai Ganpati Mandir'));
  assert.ok(res.body.places.some((place) => place.source.includes('Travel Diaries curated')));
  assert.equal(res.body.stations.length, 1);
  assert.equal(res.body.stations[0].name, 'Pune Railway Station');
  assert.equal(res.body.places.some((place) => place.name === 'Pune Railway Station'), false);
  assert.equal(res.body.places[0].name, 'Shreemant Dagdusheth Halwai Ganpati Mandir');
  assert.equal(res.body.places[1].name, 'Shaniwar Wada');
  assert.ok(res.body.places.some((place) => place.name === 'Nageswara'));
  assert.equal(res.body.places[1].type, 'Sights · Fort');
  assert.ok(res.body.places.every((place) => place.id.length <= 120));
  assert.match(res.body.places.find((place) => place.name === 'Shaniwar Wada').id, /^geoapify:[a-f0-9]{64}$/);
  assert.equal(res.body.places.some((place) => place.name?.value), false);
  assert.equal(res.body.places.some((place) => place.name === 'Generic City Lake'), false);
  assert.equal(res.body.places.some((place) => place.name === 'Raste Wada Datta Mandir'), false);
  assert.equal(res.body.places.some((place) => place.name === 'Ganpati Mandir'), false);
  assert.equal(res.body.places.some((place) => place.name === 'Nageshwar Talav'), false);
  assert.equal(res.body.places.some((place) => place.name === 'Shri Shanidev Mandir Nageshwar'), false);
  assert.equal(typeof res.body.places[0].lat, 'number');
  assert.equal(typeof res.body.places[0].distanceKm, 'number');
  assert.ok(res.body.nearby.some((place) => place.name === 'Lonavala'));
  assert.ok(res.body.nearby.some((place) => place.name === 'Bhimashankar Temple and Wildlife Sanctuary'));
  assert.ok(res.body.nearby.some((place) => place.name === 'Mahabaleshwar'));
  assert.ok(res.body.wider.some((place) => place.name === 'Mumbai'));
  assert.equal(res.body.rankingNote.includes('not verified visitor counts'), true);
  assert.equal(res.body.attribution, 'Geoapify · Map data © OpenStreetMap contributors');
});

test('Mumbai discovery groups curated city sights, nearby day trips, and wider Maharashtra separately', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
  globalThis.fetch = async (input, init = {}) => {
    if (String(input).startsWith('https://api.geoapify.com/v1/geocode/search')) {
      return new Response(JSON.stringify({
        results: [{ place_id: 'mumbai', lat: 19.076, lon: 72.8777 }],
      }), { status: 200 });
    }
    if (JSON.parse(init.body).categories.includes('public_transport.train')) {
      return new Response(JSON.stringify({ features: [] }), { status: 200 });
    }
    return new Response(JSON.stringify({ features: [] }), { status: 200 });
  };

  const res = await request(app)
    .post('/api/places/discover')
    .send({ destination: 'Mumbai' });

  assert.equal(res.status, 200);
  assert.ok(res.body.places.some((place) => place.name === 'Gateway of India'));
  assert.ok(res.body.places.some((place) => place.name === 'Elephanta Caves'));
  assert.ok(res.body.nearby.some((place) => place.name === 'Matheran'));
  assert.ok(res.body.nearby.some((place) => place.name === 'Lonavala'));
  assert.ok(res.body.wider.some((place) => place.name === 'Nashik'));
  assert.ok(res.body.wider.some((place) => place.name === 'Pune'));
  assert.ok(res.body.places.every((place) => place.distanceKm <= 25));
  assert.ok(res.body.nearby.every((place) => place.distanceKm > 25 && place.distanceKm <= 100));
  assert.ok(res.body.wider.every((place) => place.distanceKm > 100));
});

test('places discovery returns a helpful not-found message when destination cannot be geocoded', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
  globalThis.fetch = async () => new Response(JSON.stringify({ results: [] }), { status: 200 });

  const res = await request(app)
    .post('/api/places/discover')
    .send({ destination: 'Unknown Place Name' });

  assert.equal(res.status, 404);
  assert.match(res.body.message, /Could not find a map area/);
});

test('places discovery returns a safe error when Geoapify is unavailable', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
  globalThis.fetch = async () => new Response('provider detail', { status: 403 });

  const res = await request(app)
    .post('/api/places/discover')
    .send({ destination: 'Nainital' });

  assert.equal(res.status, 502);
  assert.match(res.body.message, /Place discovery is temporarily unavailable/);
  assert.equal(res.body.message.includes('provider detail'), false);
});

test('places discovery reports provider response timeouts instead of an invalid response', async () => {
  process.env.GEOAPIFY_API_KEY = 'test-geoapify-key';
  let fetchCalls = 0;
  globalThis.fetch = async () => {
    fetchCalls += 1;
    if (fetchCalls === 1) {
      return new Response(JSON.stringify({
        results: [{ place_id: 'area-pune', lat: 18.52, lon: 73.85 }],
      }), { status: 200 });
    }

    return {
      ok: true,
      json: async () => {
        const error = new Error('The operation was aborted');
        error.name = 'AbortError';
        throw error;
      },
    };
  };

  const res = await request(app)
    .post('/api/places/discover')
    .send({ destination: 'Pune' });

  assert.equal(res.status, 504);
  assert.match(res.body.message, /took too long to respond/);
});

test('place details return a sourced Wikipedia summary on demand', async () => {
  const requests = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.hostname === 'en.wikipedia.org' && url.pathname === '/w/api.php') {
      return new Response(JSON.stringify({
        query: { search: [{ title: 'Shaniwar Wada' }] },
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      extract: 'A historic fortification in Pune.',
      originalimage: { source: 'https://upload.wikimedia.org/wikipedia/commons/1/11/Shaniwar.jpg' },
      thumbnail: { source: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/11/Shaniwar.jpg/330px-Shaniwar.jpg' },
      content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Shaniwar_Wada' } },
    }), { status: 200 });
  };

  const res = await request(app).get('/api/places/details?name=Shaniwar%20Wada');
  assert.equal(res.status, 200);
  assert.equal(res.body.description, 'A historic fortification in Pune.');
  assert.equal(res.body.sourceUrl, 'https://en.wikipedia.org/wiki/Shaniwar_Wada');
  assert.equal(res.body.source, 'Wikipedia');
  assert.equal(res.body.imageUrl, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/11/Shaniwar.jpg/330px-Shaniwar.jpg');
  assert.equal(requests.length, 2);
});

test('place details select a matching article and ignore unrelated search results', async () => {
  const requests = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.pathname === '/w/api.php') {
      assert.equal(url.searchParams.get('srsearch'), 'Gateway of India');
      assert.equal(url.searchParams.get('srlimit'), '5');
      return new Response(JSON.stringify({
        query: {
          search: [
            { title: 'Mumbai Metro Line 11' },
            { title: 'Gateway of India' },
          ],
        },
      }), { status: 200 });
    }
    return new Response(JSON.stringify({
      extract: 'The Gateway is a waterfront monument.',
      originalimage: { source: 'https://upload.wikimedia.org/wikipedia/commons/a/a1/Gateway.jpg' },
      thumbnail: { source: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Gateway.jpg/330px-Gateway.jpg' },
      content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Gateway_of_India' } },
    }), { status: 200 });
  };

  const res = await request(app).get('/api/places/details?name=Gateway%20of%20India%20-%20%E0%A4%97%E0%A5%87%E0%A4%9F%E0%A4%B5%E0%A5%87');
  assert.equal(res.status, 200);
  assert.equal(res.body.description, 'The Gateway is a waterfront monument.');
  assert.equal(res.body.imageUrl, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a1/Gateway.jpg/330px-Gateway.jpg');
  assert.equal(res.body.imageSourceUrl, 'https://commons.wikimedia.org/wiki/File:Gateway.jpg');
  assert.equal(requests[1].pathname, '/api/rest_v1/page/summary/Gateway%20of%20India');
});

test('place details batch uses Commons photos when a matching Wikipedia article has no thumbnail', async () => {
  const requests = [];
  globalThis.fetch = async (input) => {
    const url = new URL(String(input));
    requests.push(url);
    if (url.hostname === 'en.wikipedia.org' && url.pathname === '/w/api.php') {
      const name = url.searchParams.get('srsearch');
      return new Response(JSON.stringify({
        query: {
          search: name === 'Juhu Beach'
            ? [{ title: 'Juhu' }]
            : [{ title: name === 'Marine Drive' ? 'Marine Drive' : 'Elephanta Caves' }],
        },
      }), { status: 200 });
    }
    if (url.pathname.startsWith('/api/rest_v1/page/summary/')) {
      const isMarineDrive = url.pathname.endsWith('/Marine%20Drive');
      return new Response(JSON.stringify({
        extract: isMarineDrive ? 'A promenade in Mumbai.' : 'A historic island cave complex.',
        content_urls: { desktop: { page: `https://en.wikipedia.org/wiki/${isMarineDrive ? 'Marine_Drive' : 'Elephanta_Caves'}` } },
        ...(isMarineDrive
          ? {}
          : {
              originalimage: { source: 'https://upload.wikimedia.org/wikipedia/commons/e/ea/Elephanta.jpg' },
              thumbnail: { source: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Elephanta.jpg/330px-Elephanta.jpg' },
            }),
      }), { status: 200 });
    }
    assert.equal(url.hostname, 'commons.wikimedia.org');
    const search = url.searchParams.get('gsrsearch');
    assert.match(search, /Mumbai/);
    const isJuhu = search.includes('Juhu Beach');
    return new Response(JSON.stringify({
      query: {
        pages: {
          1: {
            title: isJuhu ? 'File:Juhu Beach in Mumbai 01.jpg' : 'File:Marine Drive of Mumbai.jpg',
            imageinfo: [isJuhu
              ? {
                  thumburl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d4/Juhu_Beach_in_Mumbai_01.jpg/1000px-Juhu_Beach_in_Mumbai_01.jpg',
                  descriptionurl: 'https://commons.wikimedia.org/wiki/File:Juhu_Beach_in_Mumbai_01.jpg',
                }
              : {
                  thumburl: 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Marine_Drive_of_Mumbai.jpg/1000px-Marine_Drive_of_Mumbai.jpg',
                  descriptionurl: 'https://commons.wikimedia.org/wiki/File:Marine_Drive_of_Mumbai.jpg',
                }],
          },
        },
      },
    }), { status: 200 });
  };

  const res = await request(app)
    .post('/api/places/details/batch')
    .send({ destination: 'Mumbai', names: ['Marine Drive', 'Elephanta Caves', 'Juhu Beach'] });

  assert.equal(res.status, 200);
  assert.equal(res.body.length, 3);
  assert.equal(res.body[0].imageUrl, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Marine_Drive_of_Mumbai.jpg/1000px-Marine_Drive_of_Mumbai.jpg');
  assert.equal(res.body[0].imageSourceUrl, 'https://commons.wikimedia.org/wiki/File:Marine_Drive_of_Mumbai.jpg');
  assert.equal(res.body[1].imageUrl, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/e/ea/Elephanta.jpg/330px-Elephanta.jpg');
  assert.equal(res.body[2].imageUrl, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/d4/Juhu_Beach_in_Mumbai_01.jpg/1000px-Juhu_Beach_in_Mumbai_01.jpg');
  assert.equal(res.body[2].imageSourceUrl, 'https://commons.wikimedia.org/wiki/File:Juhu_Beach_in_Mumbai_01.jpg');
  assert.equal(requests.filter((url) => url.hostname === 'commons.wikimedia.org').length, 2);
});

test('place details batch rejects more stops than a tour package can contain', async () => {
  const res = await request(app)
    .post('/api/places/details/batch')
    .send({ destination: 'Mumbai', names: Array.from({ length: 9 }, (_, index) => `Place ${index}`) });

  assert.equal(res.status, 400);
});
