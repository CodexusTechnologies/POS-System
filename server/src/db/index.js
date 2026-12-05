import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { config } from '../config.js';

const here = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_SETTINGS = {
  store_name: 'Codexus Demo Store',
  store_address: '42 Innovation Avenue, Colombo 03',
  store_phone: '+94 11 234 5678',
  store_email: 'hello@codexus.tech',
  tax_id: 'VAT 123456789',
  currency: 'USD',
  locale: 'en-US',
  default_tax_rate: '8',
  tax_inclusive: 'false',
  receipt_header: 'Thank you for shopping with us!',
  receipt_footer: 'Returns accepted within 14 days with receipt. Powered by Codexus POS.',
  loyalty_enabled: 'true',
  loyalty_earn_per_unit: '1',
  loyalty_point_value_cents: '1',
  allow_negative_stock: 'false',
  require_shift: 'false',
};

let db;

export function openDb(file = config.dbFile) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  db.exec(fs.readFileSync(path.join(here, 'schema.sql'), 'utf8'));
  const insert = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(DEFAULT_SETTINGS)) insert.run(k, v);
  return db;
}

export function getDb() {
  if (!db) openDb();
  return db;
}

export const all = (sql, ...params) => getDb().prepare(sql).all(...params);
export const get = (sql, ...params) => getDb().prepare(sql).get(...params);
export const run = (sql, ...params) => getDb().prepare(sql).run(...params);

/** Run fn inside a transaction. Nested calls reuse the outer transaction. */
let depth = 0;
export function tx(fn) {
  const d = getDb();
  if (depth > 0) return fn();
  depth++;
  d.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    d.exec('COMMIT');
    return result;
  } catch (err) {
    d.exec('ROLLBACK');
    throw err;
  } finally {
    depth--;
  }
}

export function getSettings() {
  const rows = all('SELECT key, value FROM settings');
  const out = {};
  for (const r of rows) out[r.key] = r.value;
  return out;
}

export function nowLocal(date = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}:${p(date.getSeconds())}`;
}

export function audit(userId, action, entity = null, entityId = null, details = null) {
  run(
    'INSERT INTO audit_logs (user_id, action, entity, entity_id, details) VALUES (?, ?, ?, ?, ?)',
    userId ?? null,
    action,
    entity,
    entityId ?? null,
    details ? JSON.stringify(details) : null,
  );
}

/** Apply a stock change and record the movement. */
export function moveStock(productId, change, reason, { reference = null, note = null, userId = null, at = null } = {}) {
  const p = get('SELECT stock, track_stock FROM products WHERE id = ?', productId);
  if (!p) return;
  const after = Number(p.stock) + Number(change);
  run("UPDATE products SET stock = ?, updated_at = datetime('now','localtime') WHERE id = ?", after, productId);
  if (at) {
    run(
      'INSERT INTO stock_movements (product_id, change, stock_after, reason, reference, note, user_id, created_at) VALUES (?,?,?,?,?,?,?,?)',
      productId, change, after, reason, reference, note, userId, at,
    );
  } else {
    run(
      'INSERT INTO stock_movements (product_id, change, stock_after, reason, reference, note, user_id) VALUES (?,?,?,?,?,?,?)',
      productId, change, after, reason, reference, note, userId,
    );
  }
  return after;
}
