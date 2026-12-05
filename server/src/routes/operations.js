import { Router } from 'express';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { all, get, run, audit, getSettings, getDb, DEFAULT_SETTINGS } from '../db/index.js';
import { can, PERMISSIONS } from '../middleware/auth.js';
import { h, HttpError, toInt } from '../middleware/errors.js';
import { openShiftFor } from '../services/sales.js';

const router = Router();

/* ------------------------------- Shifts ------------------------------ */

export function shiftSummary(shiftId) {
  const shift = get('SELECT s.*, u.full_name AS user_name FROM shifts s JOIN users u ON u.id = s.user_id WHERE s.id = ?', shiftId);
  if (!shift) return null;
  const sales = get(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(total_cents),0) AS total_cents FROM sales WHERE shift_id = ?`, shiftId,
  );
  const byMethod = all(
    `SELECT p.method, COALESCE(SUM(p.amount_cents),0) AS amount_cents FROM payments p JOIN sales s ON s.id = p.sale_id
     WHERE s.shift_id = ? GROUP BY p.method`, shiftId,
  );
  const refunds = all('SELECT method, COALESCE(SUM(amount_cents),0) AS amount_cents FROM refunds WHERE shift_id = ? GROUP BY method', shiftId);
  const movements = all('SELECT m.*, u.full_name AS user_name FROM cash_movements m LEFT JOIN users u ON u.id = m.user_id WHERE shift_id = ? ORDER BY id', shiftId);
  const cashSales = byMethod.find((m) => m.method === 'cash')?.amount_cents || 0;
  const cashRefunds = refunds.find((m) => m.method === 'cash')?.amount_cents || 0;
  const cashIn = movements.filter((m) => m.type === 'in').reduce((s, m) => s + m.amount_cents, 0);
  const cashOut = movements.filter((m) => m.type === 'out').reduce((s, m) => s + m.amount_cents, 0);
  const expected = shift.opening_float_cents + cashSales - cashRefunds + cashIn - cashOut;
  return {
    ...shift,
    orders: sales.orders,
    sales_cents: sales.total_cents,
    by_method: byMethod,
    refunds,
    movements,
    cash_in_cents: cashIn,
    cash_out_cents: cashOut,
    cash_sales_cents: cashSales,
    cash_refunds_cents: cashRefunds,
    expected_cash_now_cents: expected,
  };
}

router.get('/shifts/current', can('shifts.manage'), h((req, res) => {
  const s = openShiftFor(req.user.id);
  res.json(s ? shiftSummary(s.id) : null);
}));

router.get('/shifts', can('shifts.manage'), h((req, res) => {
  const mine = !PERMISSIONS['shifts.view_all'].includes(req.user.role);
  res.json(all(
    `SELECT s.*, u.full_name AS user_name,
       (SELECT COUNT(*) FROM sales WHERE shift_id = s.id) AS orders,
       (SELECT COALESCE(SUM(total_cents),0) FROM sales WHERE shift_id = s.id) AS sales_cents
     FROM shifts s JOIN users u ON u.id = s.user_id ${mine ? 'WHERE s.user_id = ?' : ''} ORDER BY s.id DESC LIMIT 100`,
    ...(mine ? [req.user.id] : []),
  ));
}));

router.get('/shifts/:id', can('shifts.manage'), h((req, res) => {
  const s = shiftSummary(toInt(req.params.id));
  if (!s) throw new HttpError(404, 'Shift not found');
  if (s.user_id !== req.user.id && !PERMISSIONS['shifts.view_all'].includes(req.user.role)) throw new HttpError(403, 'Not allowed');
  res.json(s);
}));

router.post('/shifts/open', can('shifts.manage'), h((req, res) => {
  if (openShiftFor(req.user.id)) throw new HttpError(409, 'You already have an open shift');
  const r = run('INSERT INTO shifts (user_id, opening_float_cents) VALUES (?, ?)', req.user.id, Math.max(0, toInt(req.body.opening_float_cents)));
  audit(req.user.id, 'shift.open', 'shift', Number(r.lastInsertRowid));
  res.status(201).json(shiftSummary(Number(r.lastInsertRowid)));
}));

router.post('/shifts/cash', can('shifts.manage'), h((req, res) => {
  const shift = openShiftFor(req.user.id);
  if (!shift) throw new HttpError(409, 'Open a shift first');
  const type = req.body.type === 'out' ? 'out' : 'in';
  const amount = toInt(req.body.amount_cents);
  if (amount <= 0) throw new HttpError(400, 'Enter an amount');
  run('INSERT INTO cash_movements (shift_id, type, amount_cents, reason, user_id) VALUES (?,?,?,?,?)', shift.id, type, amount, req.body.reason || null, req.user.id);
  audit(req.user.id, `shift.cash_${type}`, 'shift', shift.id, { amount_cents: amount, reason: req.body.reason });
  res.json(shiftSummary(shift.id));
}));

router.post('/shifts/close', can('shifts.manage'), h((req, res) => {
  const shift = openShiftFor(req.user.id);
  if (!shift) throw new HttpError(409, 'You do not have an open shift');
  const summary = shiftSummary(shift.id);
  run(
    "UPDATE shifts SET status = 'closed', closed_at = datetime('now','localtime'), expected_cash_cents = ?, counted_cash_cents = ?, notes = ? WHERE id = ?",
    summary.expected_cash_now_cents, toInt(req.body.counted_cash_cents), req.body.notes || null, shift.id,
  );
  audit(req.user.id, 'shift.close', 'shift', shift.id, { variance_cents: toInt(req.body.counted_cash_cents) - summary.expected_cash_now_cents });
  res.json(shiftSummary(shift.id));
}));

/* ------------------------------ Dashboard ---------------------------- */

const NET = '(s.total_cents - s.refunded_cents)';

function periodStats(whereSql, ...params) {
  return get(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(${NET}),0) AS revenue_cents,
            COALESCE(SUM((SELECT SUM(si.qty - si.refunded_qty) FROM sale_items si WHERE si.sale_id = s.id)),0) AS items,
            COALESCE(SUM((SELECT SUM((si.qty - si.refunded_qty) * si.cost_cents) FROM sale_items si WHERE si.sale_id = s.id)),0) AS cost_cents,
            COALESCE(SUM(s.tax_cents),0) AS tax_cents, COUNT(DISTINCT s.customer_id) AS customers
     FROM sales s WHERE ${whereSql}`, ...params,
  );
}

router.get('/dashboard', can('reports.view'), h((_req, res) => {
  const today = periodStats("date(s.created_at) = date('now','localtime')");
  const yesterday = periodStats(
    "date(s.created_at) = date('now','localtime','-1 day') AND time(s.created_at) <= time('now','localtime')",
  );
  const days = all(
    `SELECT date(s.created_at) AS day, COUNT(*) AS orders, COALESCE(SUM(${NET}),0) AS revenue_cents
     FROM sales s WHERE date(s.created_at) > date('now','localtime','-30 days') GROUP BY day ORDER BY day`,
  );
  const hourly = all(
    `SELECT CAST(strftime('%H', s.created_at) AS INTEGER) AS hour, COUNT(*) AS orders, COALESCE(SUM(${NET}),0) AS revenue_cents
     FROM sales s WHERE date(s.created_at) = date('now','localtime') GROUP BY hour ORDER BY hour`,
  );
  const hourlyAvg = all(
    `SELECT CAST(strftime('%H', s.created_at) AS INTEGER) AS hour, COALESCE(SUM(${NET}),0) / 28.0 AS revenue_cents
     FROM sales s WHERE date(s.created_at) > date('now','localtime','-29 days') AND date(s.created_at) < date('now','localtime')
     GROUP BY hour ORDER BY hour`,
  );
  const topProducts = all(
    `SELECT si.product_id, si.name, SUM(si.qty - si.refunded_qty) AS qty, SUM(si.total_cents) AS revenue_cents
     FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE s.created_at >= datetime('now','localtime','-30 days')
     GROUP BY si.product_id, si.name ORDER BY revenue_cents DESC LIMIT 6`,
  );
  const payments = all(
    `SELECT p.method, COUNT(*) AS count, SUM(p.amount_cents) AS amount_cents FROM payments p JOIN sales s ON s.id = p.sale_id
     WHERE s.created_at >= datetime('now','localtime','-30 days') GROUP BY p.method ORDER BY amount_cents DESC`,
  );
  const categories = all(
    `SELECT COALESCE(c.name,'Uncategorised') AS name, COALESCE(c.color,'#94a3b8') AS color, SUM(si.total_cents) AS revenue_cents
     FROM sale_items si JOIN sales s ON s.id = si.sale_id LEFT JOIN products p ON p.id = si.product_id LEFT JOIN categories c ON c.id = p.category_id
     WHERE s.created_at >= datetime('now','localtime','-30 days') GROUP BY c.id ORDER BY revenue_cents DESC`,
  );
  const lowStock = all(
    `SELECT id, name, sku, stock, low_stock, unit FROM products WHERE active = 1 AND track_stock = 1 AND stock <= low_stock ORDER BY stock ASC LIMIT 8`,
  );
  const recent = all(
    `SELECT s.id, s.number, s.total_cents, s.status, s.created_at, c.name AS customer_name, u.full_name AS cashier_name
     FROM sales s LEFT JOIN customers c ON c.id = s.customer_id LEFT JOIN users u ON u.id = s.user_id ORDER BY s.id DESC LIMIT 7`,
  );
  const month = periodStats("s.created_at >= datetime('now','localtime','-30 days')");
  const prevMonth = periodStats("s.created_at >= datetime('now','localtime','-60 days') AND s.created_at < datetime('now','localtime','-30 days')");
  res.json({ today, yesterday, month, prevMonth, days, hourly, hourlyAvg, topProducts, payments, categories, lowStock, recent });
}));

/* ------------------------------- Reports ----------------------------- */

function range(req) {
  const to = req.query.to || new Date().toISOString().slice(0, 10);
  const from = req.query.from || new Date(Date.now() - 29 * 864e5).toISOString().slice(0, 10);
  return { from, to };
}

router.get('/reports/sales', can('reports.view'), h((req, res) => {
  const { from, to } = range(req);
  const W = 'date(s.created_at) BETWEEN date(?) AND date(?)';
  const summary = get(
    `SELECT COUNT(*) AS orders, COALESCE(SUM(s.subtotal_cents),0) AS gross_cents, COALESCE(SUM(s.discount_cents),0) AS discount_cents,
            COALESCE(SUM(s.tax_cents),0) AS tax_cents, COALESCE(SUM(s.total_cents),0) AS total_cents,
            COALESCE(SUM(s.refunded_cents),0) AS refunded_cents, COALESCE(SUM(${NET}),0) AS net_cents,
            COUNT(DISTINCT s.customer_id) AS customers
     FROM sales s WHERE ${W}`, from, to,
  );
  const cost = get(
    `SELECT COALESCE(SUM((si.qty - si.refunded_qty) * si.cost_cents),0) AS cost_cents, COALESCE(SUM(si.qty - si.refunded_qty),0) AS items,
            COALESCE(SUM(si.total_cents - si.tax_cents - (si.refunded_qty * 1.0 / si.qty) * (si.total_cents - si.tax_cents)),0) AS net_ex_tax_cents
     FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${W}`, from, to,
  );
  summary.cost_cents = Math.round(cost.cost_cents);
  summary.items = cost.items;
  summary.profit_cents = Math.round(cost.net_ex_tax_cents - cost.cost_cents);
  summary.margin = cost.net_ex_tax_cents > 0 ? summary.profit_cents / cost.net_ex_tax_cents : 0;
  summary.avg_ticket_cents = summary.orders ? Math.round(summary.net_cents / summary.orders) : 0;

  const daily = all(
    `SELECT date(s.created_at) AS day, COUNT(*) AS orders, SUM(${NET}) AS revenue_cents FROM sales s WHERE ${W} GROUP BY day ORDER BY day`, from, to,
  );
  const byCategory = all(
    `SELECT COALESCE(c.name,'Uncategorised') AS name, COALESCE(c.color,'#94a3b8') AS color, SUM(si.qty - si.refunded_qty) AS qty,
            SUM(si.total_cents) AS revenue_cents, SUM((si.qty - si.refunded_qty) * si.cost_cents) AS cost_cents
     FROM sale_items si JOIN sales s ON s.id = si.sale_id LEFT JOIN products p ON p.id = si.product_id LEFT JOIN categories c ON c.id = p.category_id
     WHERE ${W} GROUP BY c.id ORDER BY revenue_cents DESC`, from, to,
  );
  const topProducts = all(
    `SELECT si.product_id, si.name, si.sku, SUM(si.qty - si.refunded_qty) AS qty, SUM(si.total_cents) AS revenue_cents,
            SUM(si.total_cents - si.tax_cents) - SUM((si.qty) * si.cost_cents) AS profit_cents
     FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${W} GROUP BY si.product_id, si.name ORDER BY revenue_cents DESC LIMIT 25`, from, to,
  );
  const byCashier = all(
    `SELECT u.full_name AS name, COUNT(*) AS orders, SUM(${NET}) AS revenue_cents, AVG(${NET}) AS avg_cents
     FROM sales s JOIN users u ON u.id = s.user_id WHERE ${W} GROUP BY u.id ORDER BY revenue_cents DESC`, from, to,
  );
  const byPayment = all(
    `SELECT p.method, COUNT(*) AS count, SUM(p.amount_cents) AS amount_cents FROM payments p JOIN sales s ON s.id = p.sale_id
     WHERE ${W} GROUP BY p.method ORDER BY amount_cents DESC`, from, to,
  );
  const byTax = all(
    `SELECT si.tax_rate, SUM(si.total_cents - si.tax_cents) AS taxable_cents, SUM(si.tax_cents) AS tax_cents
     FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${W} GROUP BY si.tax_rate ORDER BY si.tax_rate`, from, to,
  );
  const heatmap = all(
    `SELECT CAST(strftime('%w', s.created_at) AS INTEGER) AS weekday, CAST(strftime('%H', s.created_at) AS INTEGER) AS hour,
            COUNT(*) AS orders, SUM(${NET}) AS revenue_cents
     FROM sales s WHERE ${W} GROUP BY weekday, hour`, from, to,
  );
  res.json({ from, to, summary, daily, byCategory, topProducts, byCashier, byPayment, byTax, heatmap });
}));

function csv(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = (v) => (v === null || v === undefined ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

router.get('/reports/export', can('reports.view'), h((req, res) => {
  const { from, to } = range(req);
  const type = req.query.type || 'sales';
  const W = 'date(s.created_at) BETWEEN date(?) AND date(?)';
  let rows;
  if (type === 'products') {
    rows = all(
      `SELECT si.sku, si.name, SUM(si.qty - si.refunded_qty) AS qty_sold, ROUND(SUM(si.total_cents)/100.0, 2) AS revenue,
              ROUND(SUM(si.tax_cents)/100.0, 2) AS tax, ROUND(SUM(si.qty * si.cost_cents)/100.0, 2) AS cost
       FROM sale_items si JOIN sales s ON s.id = si.sale_id WHERE ${W} GROUP BY si.product_id, si.name ORDER BY revenue DESC`, from, to,
    );
  } else {
    rows = all(
      `SELECT s.number AS receipt, s.created_at AS date, u.full_name AS cashier, c.name AS customer, s.status,
              ROUND(s.subtotal_cents/100.0, 2) AS subtotal, ROUND(s.discount_cents/100.0, 2) AS discount, ROUND(s.tax_cents/100.0, 2) AS tax,
              ROUND(s.total_cents/100.0, 2) AS total, ROUND(s.refunded_cents/100.0, 2) AS refunded,
              (SELECT GROUP_CONCAT(method, ' + ') FROM payments WHERE sale_id = s.id) AS payment
       FROM sales s LEFT JOIN users u ON u.id = s.user_id LEFT JOIN customers c ON c.id = s.customer_id WHERE ${W} ORDER BY s.id`, from, to,
    );
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="codexus_${type}_${from}_to_${to}.csv"`);
  res.send(csv(rows));
}));

/* ------------------------------ Settings ----------------------------- */

router.get('/settings', h((_req, res) => res.json(getSettings())));

router.put('/settings', can('settings.manage'), h((req, res) => {
  const allowed = Object.keys(DEFAULT_SETTINGS);
  const changed = {};
  for (const [k, v] of Object.entries(req.body || {})) {
    if (!allowed.includes(k)) continue;
    run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value', k, String(v));
    changed[k] = v;
  }
  audit(req.user.id, 'settings.update', 'settings', null, changed);
  res.json(getSettings());
}));

/* ------------------------------- Audit ------------------------------- */

router.get('/audit', can('audit.view'), h((req, res) => {
  res.json(all(
    `SELECT a.*, u.full_name AS user_name FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT ?`,
    Math.min(toInt(req.query.limit, 200), 1000),
  ));
}));

/* ------------------------------- Backup ------------------------------ */

router.get('/system/backup', can('settings.manage'), h((req, res) => {
  const file = path.join(os.tmpdir(), `codexus-backup-${Date.now()}.db`);
  getDb().exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
  audit(req.user.id, 'system.backup');
  res.download(file, `codexus-pos-backup-${new Date().toISOString().slice(0, 10)}.db`, () => fs.rm(file, () => {}));
}));

export default router;
