import { test } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import express from 'express';
import request from 'supertest';

process.env.CLOUDINARY_URL = 'cloudinary://key123:secret456@demo-cloud';
delete process.env.GCS_BUCKET;
const { saveUpload, serveUploads, publicMediaUrl, storageDriver } = await import('../services/storage.service.js');

const withFetch = async (reply, fn) => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, form: init.body });
    return new Response(JSON.stringify(reply.body), { status: reply.status });
  };
  try {
    await fn(calls);
  } finally {
    globalThis.fetch = original;
  }
};

test('cloudinary is used when CLOUDINARY_URL is set and no bucket', () => {
  assert.equal(storageDriver, 'cloudinary');
});

test('uploads are signed and sent to the right Cloudinary endpoint', async () => {
  await withFetch({ status: 200, body: { secure_url: 'x' } }, async (calls) => {
    const url = await saveUpload({ buffer: Buffer.from('fake'), filename: '123-abc.mp4', contentType: 'video/mp4' });
    assert.equal(url, '/uploads/123-abc.mp4');
    assert.equal(calls[0].url, 'https://api.cloudinary.com/v1_1/demo-cloud/video/upload');
    const form = calls[0].form;
    assert.equal(form.get('api_key'), 'key123');
    assert.equal(form.get('public_id'), 'uploads/123-abc');
    const expected = crypto
      .createHash('sha1')
      .update(`public_id=uploads/123-abc&timestamp=${form.get('timestamp')}secret456`)
      .digest('hex');
    assert.equal(form.get('signature'), expected);
    assert.equal(form.get('file').type, 'video/mp4');
  });
});

test('a rejected file returns 400 with the reason; a config problem returns 502 without details', async () => {
  await withFetch({ status: 400, body: { error: { message: 'File size too large' } } }, async () => {
    await assert.rejects(
      saveUpload({ buffer: Buffer.from('x'), filename: 'a.jpg', contentType: 'image/jpeg' }),
      (err) => err.statusCode === 400 && err.message === 'File size too large'
    );
  });
  await withFetch({ status: 401, body: { error: { message: 'Invalid API key' } } }, async () => {
    await assert.rejects(
      saveUpload({ buffer: Buffer.from('x'), filename: 'a.jpg', contentType: 'image/jpeg' }),
      (err) => err.statusCode === 502 && !err.message.includes('API key')
    );
  });
});

test('/uploads/<name> redirects to the Cloudinary image or video URL', async () => {
  const app = express();
  app.use('/uploads', serveUploads());
  const img = await request(app).get('/uploads/1-a.jpg');
  assert.equal(img.status, 302);
  assert.equal(img.headers.location, 'https://res.cloudinary.com/demo-cloud/image/upload/uploads/1-a.jpg');
  const vid = await request(app).get('/uploads/1-a.webm');
  assert.equal(vid.headers.location, 'https://res.cloudinary.com/demo-cloud/video/upload/uploads/1-a.webm');
  assert.equal((await request(app).get('/uploads/..%2Fsecret')).status, 404);
  assert.equal(publicMediaUrl('/uploads/1-a.png'), 'https://res.cloudinary.com/demo-cloud/image/upload/uploads/1-a.png');
  assert.equal(publicMediaUrl('https://images.unsplash.com/x'), 'https://images.unsplash.com/x');
});
