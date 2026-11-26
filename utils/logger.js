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

export const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: isProduction
    ? combine(cloudSeverity(), timestamp(), json())
    : combine(colorize(), timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }), logFormat),
  transports: [new winston.transports.Console()],
});
