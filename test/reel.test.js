import { test, before, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import { startTestApp } from './helpers.js';
import { isMentioned, isYouTubeUrl, groupIntoAreas } from '../services/reel.service.js';

const realFetch = globalThis.fetch;
let ctx;
let Post;
let requestedUrls;

// Routes simulated network calls: YouTube oEmbed gets `youtubeTitle`, Groq gets `aiJson`.
const fakeNetwork = ({ aiJson, youtubeTitle, aiText }) => {
  requestedUrls = [];
  process.env.GROQ_API_KEY = 'test-key';
  globalThis.fetch = async (url, init) => {
    const href = String(url);
    requestedUrls.push(href);
    if (href.startsWith('https://www.youtube.com/oembed')) {
      return youtubeTitle
        ? new Response(JSON.stringify({ title: youtubeTitle }), { status: 200, headers: { 'content-type': 'application/json' } })
        : new Response('Not found', { status: 404 });
    }
    const content = aiText ?? JSON.stringify(aiJson);
    return new Response(
      JSON.stringify({ id: 't', object: 'chat.completion', created: 0, model: 't', choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content } }] }),
      { status: 200, headers: { 'content-type': 'application/json' } }
    );
  };
};

before(async () => {
  ctx = await startTestApp();
  ({ default: Post } = await import('../models/post.model.js'));
  await Post.create({
    userId: 'admin', title: 'Pahalgam: Valley of Shepherds', slug: 'pahalgam', content: '<p>x</p>',
    coordinates: { lat: 34.01, lng: 75.31 },
    waypoints: [
      { name: 'Betaab Valley', lat: 34.05, lng: 75.36, day: 1 },
      { name: 'Aru Valley', lat: 34.09, lng: 75.26, day: 2 },
    ],
  });
  await Post.create({
    userId: 'admin', title: 'Gulmarg: Meadow of Flowers', slug: 'gulmarg', content: '<p>x</p>',
    coordinates: { lat: 34.05, lng: 74.38 },
  });
});

afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.GROQ_API_KEY;
});

after(() => ctx.stop());

test('only names that really appear in the caption are accepted', () => {
  const caption = 'Sunrise at Betab valley 😍 then lunch in Pahalgam #kashmir';
  assert.equal(isMentioned('Pahalgam', caption), true);
  assert.equal(isMentioned('Betaab Valley', 'Sunrise at Betaab Valley'), true);
  assert.equal(isMentioned('Sonamarg', caption), false);
  assert.equal(isMentioned('गुलमर्ग', 'गुलमर्ग में बर्फ़'), true, 'Hindi captions work');
});

test('only https YouTube links are ever fetched', () => {
  assert.equal(isYouTubeUrl('https://www.youtube.com/watch?v=abc'), true);
  assert.equal(isYouTubeUrl('https://youtu.be/abc'), true);
  assert.equal(isYouTubeUrl('http://169.254.169.254/latest/meta-data'), false);
  assert.equal(isYouTubeUrl('https://youtube.com.evil.example/watch'), false);
  assert.equal(isYouTubeUrl('https://www.instagram.com/reel/xyz'), false);
});

test('places near each other form one area', () => {
  const areas = groupIntoAreas([
    { lat: 34.01, lng: 75.31 },
    { lat: 34.05, lng: 75.36 },
    { lat: 34.05, lng: 74.38 },
  ]);
  assert.equal(areas.length, 2);
});

test('a reel caption becomes verified places, areas, warnings and a suggested trip length', async () => {
  fakeNetwork({
    aiJson: {
      places: [
        { name: 'Pahalgam', state: 'Jammu and Kashmir' },
        { name: 'Betaab Valley', state: 'Jammu and Kashmir' },
        { name: 'Gulmarg', state: 'Jammu and Kashmir' },
        { name: 'Doodhpathri', state: 'Jammu and Kashmir' },
        { name: 'Sonamarg', state: 'Jammu and Kashmir' },
      ],
      interests: ['nature', 'photography', 'not-a-real-interest'],
    },
  });
  const res = await request(ctx.app).post('/api/ai/reel').send({
    text: '5 days in Kashmir 🏔️ Pahalgam ➜ Betaab Valley ➜ Gulmarg gondola ➜ hidden gem Doodhpathri #travel',
  });
  assert.equal(res.status, 200, res.body.message);

  const names = res.body.places.map((p) => p.name);
  assert.deepEqual(names, ['Pahalgam', 'Betaab Valley', 'Gulmarg', 'Doodhpathri'], 'Sonamarg was invented by the AI and is dropped');
  const betaab = res.body.places.find((p) => p.name === 'Betaab Valley');
  assert.equal(betaab.matchType, 'stop');
  assert.equal(betaab.guide.slug, 'pahalgam');
  assert.equal(res.body.places.find((p) => p.name === 'Doodhpathri').verified, false);

  assert.equal(res.body.areas, 2);
  assert.ok(res.body.spanKm > 70);
  assert.equal(res.body.destination, 'Pahalgam');
  assert.ok(res.body.suggestedDays >= 3);
  assert.deepEqual(res.body.interests, ['nature', 'photography']);
  assert.ok(res.body.warnings.some((w) => /2 different areas/.test(w)));
  assert.ok(res.body.warnings.some((w) => /Doodhpathri/.test(w)));
});

test('a YouTube link is read through oEmbed; Instagram needs the caption', async () => {
  fakeNetwork({ youtubeTitle: 'Gulmarg in winter - snow, gondola and skiing', aiJson: { places: [{ name: 'Gulmarg' }] } });
  const yt = await request(ctx.app).post('/api/ai/reel').send({ url: 'https://www.youtube.com/watch?v=abc123' });
  assert.equal(yt.status, 200, yt.body.message);
  assert.equal(yt.body.source.youtubeTitle, 'Gulmarg in winter - snow, gondola and skiing');
  assert.equal(yt.body.places[0].guide.slug, 'gulmarg');

  fakeNetwork({ aiJson: { places: [] } });
  const insta = await request(ctx.app).post('/api/ai/reel').send({ url: 'https://www.instagram.com/reel/xyz' });
  assert.equal(insta.status, 400);
  assert.match(insta.body.message, /paste the reel's caption/i);
  assert.ok(!requestedUrls.some((u) => u.includes('instagram')), 'Instagram is never fetched');
});

test('honest answers when nothing is found or input is bad', async () => {
  fakeNetwork({ aiJson: { places: [] } });
  const none = await request(ctx.app).post('/api/ai/reel').send({ text: 'Best day ever with friends!!' });
  assert.equal(none.status, 404);

  assert.equal((await request(ctx.app).post('/api/ai/reel').send({})).status, 400);
  assert.equal((await request(ctx.app).post('/api/ai/reel').send({ url: 'not a url' })).status, 400);
});

test('the planner fits the reel places in, or says which to skip', async () => {
  fakeNetwork({ aiText: '### Day 1: Pahalgam\nAru Valley walk.' });
  let prompt;
  const routed = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    prompt = JSON.parse(init.body).messages[0].content;
    return routed(url, init);
  };
  const res = await request(ctx.app)
    .post('/api/ai/plan')
    .send({ destination: 'Pahalgam', days: 3, budget: 'Budget', mustSee: ['Aru Valley', 'Gulmarg'] });
  assert.equal(res.status, 200, res.body.message);
  assert.match(prompt, /saw in a reel and wants to include: Aru Valley, Gulmarg/);
  assert.match(prompt, /say which to skip/);
});
