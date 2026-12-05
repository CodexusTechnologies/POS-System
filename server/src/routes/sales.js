import { Router } from 'express';
import { all, get, run, audit } from '../db/index.js';
import { can } from '../middleware/auth.js';
import { h, HttpError, toInt } from '../middleware/errors.js';
import { createSale, getSale, refundSale } from '../services/sales.js';

const router = Router();

router.post('/sales', can('pos.sell'), h((req, res) => {
  const sale = createSale(req.body, req.user);
  if (req.body.held_order_id) run('DELETE FROM held_orders WHERE id = ?', req.body.held_order_id);
  res.status(201).json(sale);
}));

router.get('/sales', can('sales.view'), h((req, res) => {
  const where = [];
  const params = [];
  if (req.query.from) { where.push('date(s.created_at) >= date(?)'); params.push(req.query.from); }
  if (req.query.to) { where.push('date(s.created_at) <= date(?)'); params.push(req.query.to); }
  if (req.query.status) { where.push('s.status = ?'); params.push(req.query.status); }
  if (req.query.customer_id) { where.push('s.customer_id = ?'); params.push(toInt(req.query.customer_id)); }
  if (req.query.user_id) { where.push('s.user_id = ?'); params.push(toInt(req.query.user_id)); }
  if (req.query.method) { where.push('EXISTS (SELECT 1 FROM payments p WHERE p.sale_id = s.id AND p.method = ?)'); params.push(req.query.method); }
  if (req.query.q) {
    where.push('(s.number LIKE ? OR c.name LIKE ? OR c.phone LIKE ?)');
    params.push(`%${req.query.q}%`, `%${req.query.q}%`, `%${req.query.q}%`);
  }
  if (req.user.role === 'cashier' && req.query.mine !== '0') { where.push('s.user_id = ?'); params.push(req.user.id); }
  const w = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const limit = Math.min(toInt(req.query.limit, 50), 500);
  const offset = Math.max(0, toInt(req.query.offset, 0));
  const rows = all(
    `SELECT s.id, s.number, s.status, s.total_cents, s.refunded_cents, s.discount_cents, s.tax_cents, s.created_at,
            u.full_name AS cashier_name, c.name AS customer_name,
            (SELECT SUM(qty) FROM sale_items WHERE sale_id = s.id) AS item_count,
            (SELECT GROUP_CONCAT(DISTINCT method) FROM payments WHERE sale_id = s.id) AS methods
     FROM sales s LEFT JOIN users u ON u.id = s.user_id LEFT JOIN customers c ON c.id = s.customer_id
     ${w} ORDER BY s.id DESC LIMIT ? OFFSET ?`,
    ...params, limit, offset,
  );
  const totals = get(
    `SELECT COUNT(*) AS count, COALESCE(SUM(s.total_cents - s.refunded_cents),0) AS net_cents
     FROM sales s LEFT JOIN customers c ON c.id = s.customer_id ${w}`, ...params,
  );
  res.json({ rows, ...totals, limit, offset });
}));

router.get('/sales/:id', can('sales.view'), h((req, res) => {
  const sale = getSale(req.params.id);
  if (!sale) throw new HttpError(404, 'Sale not found');
  res.json(sale);
}));

router.post('/sales/:id/refund', can('sales.refund'), h((req, res) => {
  res.json(refundSale(toInt(req.params.id), req.body, req.user));
}));

/* ---------------------------- Held orders ---------------------------- */

router.get('/held-orders', can('pos.sell'), h((_req, res) => {
  const rows = all(
    'SELECT h.*, u.full_name AS user_name FROM held_orders h LEFT JOIN users u ON u.id = h.user_id ORDER BY h.id DESC',
  );
  res.json(rows.map((r) => ({ ...r, payload: JSON.parse(r.payload) })));
}));

router.post('/held-orders', can('pos.sell'), h((req, res) => {
  const payload = req.body.payload;
  if (!payload || !Array.isArray(payload.items) || !payload.items.length) throw new HttpError(400, 'Nothing to hold');
  const count = get('SELECT COUNT(*) AS n FROM held_orders').n;
  const label = (req.body.label || '').trim() || `Order ${count + 1}`;
  const r = run('INSERT INTO held_orders (user_id, label, payload) VALUES (?,?,?)', req.user.id, label, JSON.stringify(payload));
  audit(req.user.id, 'order.hold', 'held_order', Number(r.lastInsertRowid), { label });
  res.status(201).json({ id: Number(r.lastInsertRowid), label });
}));

router.delete('/held-orders/:id', can('pos.sell'), h((req, res) => {
  run('DELETE FROM held_orders WHERE id = ?', req.params.id);
  res.json({ ok: true });
}));

export default router;
