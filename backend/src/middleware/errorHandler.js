const config = require('../config');

/** Error carrying an HTTP status; thrown by services, rendered by errorHandler. */
class HttpError extends Error {
  constructor(statusCode, message, extra = {}) {
    super(message);
    this.statusCode = statusCode;
    this.extra = extra;
  }
}

function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  if (err.name === 'ZodError') {
    return res.status(400).json({ success: false, error: 'Validation failed', details: err.errors });
  }
  if (err.name === 'MulterError') {
    const msg = err.code === 'LIMIT_FILE_SIZE' ? 'File size exceeds the 10MB limit.' : `Upload error: ${err.message}`;
    return res.status(400).json({ success: false, error: msg });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, error: 'Request body too large.' });
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, error: 'Malformed JSON body.' });
  }

  const statusCode = err.statusCode && err.statusCode >= 400 && err.statusCode < 600 ? err.statusCode : 500;
  if (statusCode >= 500) {
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, err.stack || err.message);
  }
  const message = statusCode >= 500 && config.isProduction
    ? 'Internal server error.'
    : (err.message || 'Internal server error.');

  res.status(statusCode).json({
    success: false,
    error: message,
    ...(err.extra || {}),
    ...(config.env === 'development' && statusCode >= 500 ? { stack: err.stack } : {}),
  });
}

function notFoundHandler(req, res) {
  res.status(404).json({ success: false, error: `Route not found: ${req.method} ${req.originalUrl}` });
}

module.exports = { errorHandler, notFoundHandler, HttpError };
