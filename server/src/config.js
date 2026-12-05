import path from 'node:path';
import { fileURLToPath } from 'node:url';
import crypto from 'node:crypto';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..', '..');

const env = process.env;

if (!env.JWT_SECRET && env.NODE_ENV === 'production') {
  console.warn('[codexus-pos] JWT_SECRET is not set. A random secret is used and sessions will reset on restart.');
}

export const config = {
  port: Number(env.PORT) || 4000,
  host: env.HOST || '0.0.0.0',
  env: env.NODE_ENV || 'development',
  dbFile: env.DB_FILE || path.join(ROOT, 'data', 'codexus-pos.db'),
  jwtSecret: env.JWT_SECRET || (env.NODE_ENV === 'production' ? crypto.randomBytes(48).toString('hex') : 'codexus-dev-secret-change-me'),
  jwtExpiresIn: env.JWT_EXPIRES_IN || '12h',
  clientDist: path.join(ROOT, 'client', 'dist'),
  corsOrigin: env.CORS_ORIGIN || '*',
  seedDemo: env.SEED_DEMO !== 'false',
};
