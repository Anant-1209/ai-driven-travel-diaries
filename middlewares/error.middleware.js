import { logger } from '../utils/logger.js';

const GENERIC_SERVER_ERROR = 'Something went wrong on our side. Please try again.';

// Maps library errors to a safe status and message; internal details never reach the client.
const normalize = (err) => {
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0] || 'value';
    return { statusCode: 409, message: `That ${field} is already in use.` };
  }
  if (err.name === 'ValidationError') {
    const message = Object.values(err.errors || {})
      .map((e) => e.message)
      .join('. ');
    return { statusCode: 400, message: message || 'Invalid input data' };
  }
  if (err.name === 'CastError') return { statusCode: 400, message: 'Invalid id' };
  if (err.name === 'MulterError') {
    const tooLarge = err.code === 'LIMIT_FILE_SIZE';
    return { statusCode: tooLarge ? 413 : 400, message: tooLarge ? 'File is too large.' : err.message };
  }
  if (err.type === 'entity.too.large') return { statusCode: 413, message: 'Request is too large.' };
  if (err.type === 'entity.parse.failed') return { statusCode: 400, message: 'Malformed JSON body.' };

  const statusCode = err.statusCode || err.status || 500;
  // Only errors raised deliberately via errorHandler() carry a user-facing message for 5xx.
  const message = statusCode < 500 || err.expose ? err.message : GENERIC_SERVER_ERROR;
  return { statusCode, message: message || GENERIC_SERVER_ERROR };
};

export const globalErrorMiddleware = (err, req, res, next) => {
  const { statusCode, message } = normalize(err);

  // Client mistakes (4xx) are expected traffic; only server faults are errors.
  logger.log(
    statusCode >= 500 ? 'error' : 'warn',
    `[${req.method}] ${req.originalUrl} >> StatusCode:: ${statusCode}, Message:: ${
      statusCode >= 500 && !err.expose ? err.stack || err.message : message
    }`
  );

  if (res.headersSent) return next(err);
  res.status(statusCode).json({
    success: false,
    statusCode,
    message,
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack }),
  });
};
