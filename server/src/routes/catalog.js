import { Router } from 'express';
import { all, get, run, tx, audit, moveStock, getSettings } from '../db/index.js';
import { can } from '../middleware/auth.js';
import { h, HttpError, requireFields, toInt, toNum } from '../middleware/errors.js';

const router = Router();

/* ---------------------------- Categories ---------------------------- */

router.get('/categories', can('products.view'), h((_req, res) => {
  res.json(all(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id AND p.active = 1) AS product_count
                FROM categories c ORDER BY c.sort_order, c.name`));
}));

router.post('/categories', can('products.manage'), h((req, res) => {
  requireFields(req.body, ['name']);
  const { name, color = '#0B1BA8', icon = 'package', sort_order = 0 } = req.body;
  const r = run('INSERT INTO categories (name, color, icon, sort_order) VALUES (?,?,?,?)', name.trim(), color, icon, toInt(sort_order));
  audit(req.user.id, 'category.create', 'category', Number(r.lastInsertRowid), { name });
  res.status(201).json(get('SELECT * FROM categories WHERE id = ?', r.lastInsertRowid));
}));

router.put('/categories/:id', can('products.manage'), h((req, res) => {
  const c = get('SELECT * FROM categories WHERE id = ?', req.params.id);
  if (!c) throw new HttpError(404, 'Category not found');
  const next = { ...c, ...req.body };
  run('UPDATE categories SET name = ?, color = ?, icon = ?, sort_order = ? WHERE id = ?', next.name, next.color, next.icon, toInt(next.sort_order), c.id);
  audit(req.user.id, 'category.update', 'category', c.id);
  res.json(get('SELECT * FROM categories WHERE id = ?', c.id));
}));

router.delete('/categories/:id', can('products.manage'), h((req, res) => {
  run('DELETE FROM categories WHERE id = ?', req.params.id);
  audit(req.user.id, 'category.delete', 'category', toInt(req.params.id));
  res.json({ ok: true });
}));

/* ----------------------------- Products ----------------------------- */

const PRODUCT_SELECT = `SELECT p.*, c.name AS category_name, c.color AS category_color, c.icon AS category_icon
  FROM products p LEFT JOIN categories c ON c.id = p.category_id`;

router.get('/products', can('products.view'), h((req, res) => {
  const where = [];
  const params = [];
  if (req.query.active !== 'all') where.push('p.active = 1');
  if (req.query.category_id) { where.push('p.category_id = ?'); params.push(toInt(req.query.category_id)); }
  if (req.query.low_stock === '1') where.push('p.track_stock = 1 AND p.stock <= p.low_stock');
  if (req.query.q) {
    where.push('(p.name LIKE ? OR p.sku LIKE ? OR p.barcode = ?)');
    params.push(`%${req.query.q}%`, `%${req.query.q}%`, req.query.q);
  }
  const sql = `${PRODUCT_SELECT} ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY p.favorite DESC, p.name`;
  res.json(all(sql, ...params));
}));

router.get('/products/lookup/:code', can('products.view'), h((req, res) => {
  const p = get(`${PRODUCT_SELECT} WHERE (p.barcode = ? OR p.sku = ?) AND p.active = 1`, req.params.code, req.params.code);
  if (!p) throw new HttpError(404, `No product matches ${req.params.code}`);
  res.json(p);
}));

router.get('/products/:id', can('products.view'), h((req, res) => {
  const p = get(`${PRODUCT_SELECT} WHERE p.id = ?`, req.params.id);
  if (!p) throw new HttpError(404, 'Product not found');
  p.movements = all(
    `SELECT m.*, u.full_name AS user_name FROM stock_movements m LEFT JOIN users u ON u.id = m.user_id
     WHERE m.product_id = ? ORDER BY m.id DESC LIMIT 50`, p.id,
  );
  p.sales_30d = get(
    `SELECT COALESCE(SUM(si.qty - si.refunded_qty),0) AS qty, COALESCE(SUM(si.total_cents),0) AS revenue_cents
     FROM sale_items si JOIN sales s ON s.id = si.sale_id
     WHERE si.product_id = ? AND s.created_at >= datetime('now','localtime','-30 days')`, p.id,
  );
  res.json(p);
}));

function productInput(body, existing = {}) {
  const settings = getSettings();
  const v = { ...existing, ...body };
  return {
    sku: String(v.sku || '').trim(),
    barcode: v.barcode ? String(v.barcode).trim() : null,
    name: String(v.name || '').trim(),
    description: v.description || null,
    category_id: v.category_id ? toInt(v.category_id) : null,
    price_cents: Math.max(0, toInt(v.price_cents)),
    cost_cents: Math.max(0, toInt(v.cost_cents)),
    tax_rate: v.tax_rate === undefined || v.tax_rate === '' ? toNum(settings.default_tax_rate) : toNum(v.tax_rate),
    low_stock: toNum(v.low_stock, 5),
    unit: v.unit || 'pcs',
    track_stock: v.track_stock === false || v.track_stock === 0 ? 0 : 1,
    favorite: v.favorite ? 1 : 0,
    active: v.active === false || v.active === 0 ? 0 : 1,
  };
}

router.post('/products', can('products.manage'), h((req, res) => {
  requireFields(req.body, ['name', 'price_cents']);
  const body = { ...req.body };
  if (!body.sku) body.sku = `SKU${Date.now().toString().slice(-8)}`;
  const p = productInput(body);
  const id = tx(() => {
    const r = run(
      `INSERT INTO products (sku, barcode, name, description, category_id, price_cents, cost_cents, tax_rate, low_stock, unit, track_stock, favorite, active, stock)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,0)`,
      p.sku, p.barcode, p.name, p.description, p.category_id, p.price_cents, p.cost_cents, p.tax_rate, p.low_stock, p.unit, p.track_stock, p.favorite, p.active,
    );
    const newId = Number(r.lastInsertRowid);
    const initial = toNum(req.body.stock);
    if (initial) moveStock(newId, initial, 'initial', { userId: req.user.id, note: 'Opening stock' });
    audit(req.user.id, 'product.create', 'product', newId, { name: p.name });
    return newId;
  });
  res.status(201).json(get(`${PRODUCT_SELECT} WHERE p.id = ?`, id));
}));

router.put('/products/:id', can('products.manage'), h((req, res) => {
  const existing = get('SELECT * FROM products WHERE id = ?', req.params.id);
  if (!existing) throw new HttpError(404, 'Product not found');
  const p = productInput(req.body, existing);
  run(
    `UPDATE products SET sku=?, barcode=?, name=?, description=?, category_id=?, price_cents=?, cost_cents=?, tax_rate=?, low_stock=?, unit=?,
     track_stock=?, favorite=?, active=?, updated_at=datetime('now','localtime') WHERE id = ?`,
    p.sku, p.barcode, p.name, p.description, p.category_id, p.price_cents, p.cost_cents, p.tax_rate, p.low_stock, p.unit, p.track_stock, p.favorite, p.active, existing.id,
  );
  const changes = {};
  for (const k of ['price_cents', 'cost_cents', 'name', 'active']) if (existing[k] !== p[k]) changes[k] = [existing[k], p[k]];
  audit(req.user.id, 'product.update', 'product', existing.id, changes);
  res.json(get(`${PRODUCT_SELECT} WHERE p.id = ?`, existing.id));
}));

router.delete('/products/:id', can('products.manage'), h((req, res) => {
  // Soft delete keeps sales history intact
  run("UPDATE products SET active = 0, updated_at = datetime('now','localtime') WHERE id = ?", req.params.id);
  audit(req.user.id, 'product.archive', 'product', toInt(req.params.id));
  res.json({ ok: true });
}));

/* ----------------------------- Inventory ---------------------------- */

router.post('/inventory/adjust', can('inventory.manage'), h((req, res) => {
  requireFields(req.body, ['product_id']);
  const { product_id, mode = 'change', reason = 'adjustment', note } = req.body;
  const p = get('SELECT * FROM products WHERE id = ?', product_id);
  if (!p) throw new HttpError(404, 'Product not found');
  const valid = ['adjustment', 'damage', 'count', 'purchase'];
  if (!valid.includes(reason)) throw new HttpError(400, 'Invalid reason');
  const change = mode === 'set' ? toNum(req.body.quantity) - p.stock : toNum(req.body.quantity);
  if (!change) throw new HttpError(400, 'Nothing to change');
  const after = tx(() => moveStock(p.id, change, mode === 'set' ? 'count' : reason, { note, userId: req.user.id }));
  audit(req.user.id, 'inventory.adjust', 'product', p.id, { change, reason, note });
  res.json({ product_id: p.id, stock: after });
}));

router.get('/inventory/movements', can('inventory.manage'), h((req, res) => {
  const params = [];
  let where = '';
  if (req.query.product_id) { where = 'WHERE m.product_id = ?'; params.push(toInt(req.query.product_id)); }
  res.json(all(
    `SELECT m.*, p.name AS product_name, p.sku, p.unit, u.full_name AS user_name
     FROM stock_movements m JOIN products p ON p.id = m.product_id LEFT JOIN users u ON u.id = m.user_id
     ${where} ORDER BY m.id DESC LIMIT ?`, ...params, Math.min(toInt(req.query.limit, 200), 1000),
  ));
}));

router.get('/inventory/summary', can('products.view'), h((_req, res) => {
  res.json(get(
    `SELECT COUNT(*) AS products,
            COALESCE(SUM(CASE WHEN track_stock = 1 THEN stock * cost_cents END), 0) AS stock_value_cents,
            COALESCE(SUM(CASE WHEN track_stock = 1 THEN stock * price_cents END), 0) AS retail_value_cents,
            SUM(CASE WHEN track_stock = 1 AND stock <= low_stock AND stock > 0 THEN 1 ELSE 0 END) AS low_stock,
            SUM(CASE WHEN track_stock = 1 AND stock <= 0 THEN 1 ELSE 0 END) AS out_of_stock
     FROM products WHERE active = 1`,
  ));
}));

export default router;
