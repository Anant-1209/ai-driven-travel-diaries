import winston from 'winston';

const { combine, timestamp, printf, colorize, json } = winston.format;

const logFormat = printf(({ level, message, timestamp }) => {
  return `${timestamp} ${level}: ${message}`;
});

// Google Cloud Logging reads `severity` from JSON lines written to stdout.
const cloudSeverity = winston.format((info) => {
  info.severity = info.level === 'warn' ? 'WARNING' : info.level.toUpperCase();
  return info;
});

const isProduction = process.env.NODE_ENV === 'production';

const LEVEL = Symbol.for('level');
const MESSAGE = Symbol.for('message');

// Pushes log lines to Grafana Loki (e.g. Grafana Cloud free tier) in batches over HTTPS.
export class LokiTransport extends winston.Transport {
  constructor({ url, user, token, labels, flushMs = 5000, batchSize = 200, maxBuffer = 2000, ...opts }) {
    super(opts);
    this.endpoint = `${url.replace(/\/+$/, '')}/loki/api/v1/push`;
    this.auth = `Basic ${Buffer.from(`${user}:${token}`).toString('base64')}`;
    this.labels = labels;
    this.batchSize = batchSize;
    this.maxBuffer = maxBuffer;
    this.buffer = [];
    this.lastErrorAt = 0;
    this.timer = setInterval(() => this.flush(), flushMs);
    this.timer.unref();
  }

  log(info, callback) {
    if (this.buffer.length >= this.maxBuffer) this.buffer.shift();
    this.buffer.push([info[LEVEL] || info.level, `${Date.now()}000000`, info[MESSAGE] ?? String(info.message)]);
    if (this.buffer.length >= this.batchSize) this.flush();
    callback();
  }

  async flush() {
    if (!this.buffer.length) return;
    const batch = this.buffer.splice(0);
    const streams = {};
    for (const [level, ts, line] of batch) {
      (streams[level] ||= { stream: { ...this.labels, level }, values: [] }).values.push([ts, line]);
    }
    try {
      const res = await fetch(this.endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: this.auth },
        body: JSON.stringify({ streams: Object.values(streams) }),
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
    } catch (err) {
      // console, not logger: logging a failed push through the logger would loop forever.
      if (Date.now() - this.lastErrorAt > 60000) {
        this.lastErrorAt = Date.now();
        console.error(`Loki push failed, ${batch.length} log lines dropped: ${err.message}`);
      }
    }
  }

  close() {
    clearInterval(this.timer);
  }
}

const { LOKI_URL, LOKI_USER, LOKI_TOKEN } = process.env;
const loki =
  LOKI_URL && LOKI_USER && LOKI_TOKEN
    ? new LokiTransport({
        url: LOKI_URL,
        user: LOKI_USER,
        token: LOKI_TOKEN,
        labels: { service_name: 'travel-diaries', env: process.env.LOKI_ENV || process.env.NODE_ENV || 'development' },
      })
    : null;

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: isProduction
    ? combine(cloudSeverity(), timestamp(), json())
    : combine(colorize(), timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }), logFormat),
  transports: [new winston.transports.Console(), ...(loki ? [loki] : [])],
});

export const lokiEnabled = Boolean(loki);
export const flushLogs = () => (loki ? loki.flush() : Promise.resolve());
