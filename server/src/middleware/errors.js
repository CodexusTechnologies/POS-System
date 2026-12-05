export class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

/** Wrap a sync or async route handler so thrown errors reach the error middleware. */
export const h = (fn) => (req, res, next) => {
  try {
    const out = fn(req, res, next);
    if (out && typeof out.then === 'function') out.catch(next);
  } catch (err) {
    next(err);
  }
};

export function notFound(_req, _res, next) {
  next(new HttpError(404, 'Not found'));
}

// eslint-disable-next-line no-unused-vars
export function errorHandler(err, _req, res, _next) {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';
  if (/UNIQUE constraint failed/i.test(message)) {
    status = 409;
    const field = message.split('.').pop();
    message = `A record with this ${field} already exists`;
  } else if (/FOREIGN KEY constraint failed/i.test(message)) {
    status = 409;
    message = 'This record is in use and cannot be removed';
  }
  if (status >= 500) console.error(err);
  res.status(status).json({ error: message, details: err.details });
}

/** Tiny validation helpers */
export function requireFields(body, fields) {
  const missing = fields.filter((f) => body[f] === undefined || body[f] === null || body[f] === '');
  if (missing.length) throw new HttpError(400, `Missing required field: ${missing.join(', ')}`);
}

export const toInt = (v, d = 0) => {
  const n = Number.parseInt(v, 10);
  return Number.isFinite(n) ? n : d;
};

export const toNum = (v, d = 0) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};
