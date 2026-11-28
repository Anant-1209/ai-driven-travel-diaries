import { test } from 'node:test';
import assert from 'node:assert/strict';
import winston from 'winston';
import { LokiTransport, lokiEnabled, flushLogs } from '../utils/logger.js';

const withFetch = async (status, fn) => {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, headers: init.headers, body: JSON.parse(init.body) });
    return new Response('', { status });
  };
  try {
    await fn(calls);
  } finally {
    globalThis.fetch = original;
  }
};

const makeLogger = (transport) =>
  winston.createLogger({ format: winston.format.combine(winston.format.timestamp(), winston.format.json()), transports: [transport] });

test('loki is off when LOKI_* env vars are not set', async () => {
  assert.equal(lokiEnabled, false);
  await flushLogs();
});

test('log lines are batched per level and pushed with basic auth', async () => {
  const transport = new LokiTransport({ url: 'https://logs.example.net/', user: '12345', token: 'glc_secret', labels: { service_name: 'travel-diaries', env: 'test' } });
  const log = makeLogger(transport);
  await withFetch(204, async (calls) => {
    log.info('server started');
    log.error('boom', { status: 500 });
    log.info('request', { path: '/api/post', status: 200 });
    await transport.flush();

    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, 'https://logs.example.net/loki/api/v1/push');
    assert.equal(calls[0].headers.Authorization, `Basic ${Buffer.from('12345:glc_secret').toString('base64')}`);
    const streams = calls[0].body.streams;
    const info = streams.find((s) => s.stream.level === 'info');
    const error = streams.find((s) => s.stream.level === 'error');
    assert.deepEqual(info.stream, { service_name: 'travel-diaries', env: 'test', level: 'info' });
    assert.equal(info.values.length, 2);
    assert.match(info.values[0][0], /^\d{19}$/);
    assert.equal(JSON.parse(info.values[1][1]).path, '/api/post');
    assert.equal(JSON.parse(error.values[0][1]).message, 'boom');

    await transport.flush();
    assert.equal(calls.length, 1, 'empty buffer sends nothing');
  });
  transport.close();
});

test('a failing push drops the batch without throwing', async () => {
  const transport = new LokiTransport({ url: 'https://logs.example.net', user: 'u', token: 't', labels: {} });
  const log = makeLogger(transport);
  const originalError = console.error;
  const printed = [];
  console.error = (msg) => printed.push(msg);
  try {
    await withFetch(401, async () => {
      log.warn('first');
      await transport.flush();
      log.warn('second');
      await transport.flush();
    });
  } finally {
    console.error = originalError;
    transport.close();
  }
  assert.equal(transport.buffer.length, 0);
  assert.equal(printed.length, 1, 'failure is reported at most once a minute');
  assert.match(printed[0], /HTTP 401/);
});

test('buffer is capped so a long outage cannot exhaust memory', async () => {
  const transport = new LokiTransport({ url: 'https://logs.example.net', user: 'u', token: 't', labels: {}, batchSize: 1000, maxBuffer: 3 });
  const log = makeLogger(transport);
  for (const n of [1, 2, 3, 4, 5]) log.info(`line ${n}`);
  assert.equal(transport.buffer.length, 3);
  assert.equal(JSON.parse(transport.buffer[0][2]).message, 'line 3');
  transport.buffer = [];
  transport.close();
});
