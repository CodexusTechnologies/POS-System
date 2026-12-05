import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { all, get, run, tx, audit, moveStock } from '../db/index.js';
import { can } from '../middleware/auth.js';
import { h, HttpError, requireFields, toInt, toNum } from '../middleware/errors.js';

const router = Router();

/* ----------------------------- Customers ---------------------------- */

router.get('/customers', can('customers.view'), h((req, res) => {
  const q = req.query.q ? `%${req.query.q}%` : null;
  const sort = { spent: 'total_spent_cents DESC', recent: 'last_visit_at DESC', name: 'name' }[req.query.sort] || 'name';
  res.json(all(
    `SELECT * FROM customers ${q ? 'WHERE name LIKE ? OR phone LIKE ? OR email LIKE ?' : ''} ORDER BY ${sort} LIMIT ?`,
    ...(q ? [q, q, q] : []), Math.min(toInt(req.query.limit, 200), 1000),
  ));
}));

router.get('/customers/:id', can('customers.view'), h((req, res) => {
  const c = get('SELECT * FROM customers WHERE id = ?', req.params.id);
  if (!c) throw new HttpError(404, 'Customer not found');
  c.sales = all(
    `SELECT s.id, s.number, s.status, s.total_cents, s.created_at, (SELECT SUM(qty) FROM sale_items WHERE sale_id = s.id) AS item_count
     FROM sales s WHERE s.customer_id = ? ORDER BY s.id DESC LIMIT 50`, c.id,
  );
  c.favorites = all(
    `SELECT si.name, SUM(si.qty) AS qty FROM sale_items si JOIN sales s ON s.id = si.sale_id
     WHERE s.customer_id = ? GROUP BY si.name ORDER BY qty DESC LIMIT 5`, c.id,
  );
  res.json(c);
}));

function customerFields(b) {
  return [String(b.name || '').trim(), b.phone || null, b.email || null, b.address || null, b.notes || null];
}

router.post('/customers', can('customers.manage'), h((req, res) => {
  requireFields(req.body, ['name']);
  const r = run('INSERT INTO customers (name, phone, email, address, notes) VALUES (?,?,?,?,?)', ...customerFields(req.body));
  audit(req.user.id, 'customer.create', 'customer', Number(r.lastInsertRowid));
  res.status(201).json(get('SELECT * FROM customers WHERE id = ?', r.lastInsertRowid));
}));

router.put('/customers/:id', can('customers.manage'), h((req, res) => {
  const c = get('SELECT * FROM customers WHERE id = ?', req.params.id);
  if (!c) throw new HttpError(404, 'Customer not found');
  run('UPDATE customers SET name=?, phone=?, email=?, address=?, notes=? WHERE id = ?', ...customerFields({ ...c, ...req.body }), c.id);
  if (req.body.loyalty_points !== undefined && ['admin', 'manager'].includes(req.user.role)) {
    run('UPDATE customers SET loyalty_points = ? WHERE id = ?', Math.max(0, toInt(req.body.loyalty_points)), c.id);
  }
  audit(req.user.id, 'customer.update', 'customer', c.id);
  res.json(get('SELECT * FROM customers WHERE id = ?', c.id));
}));

router.delete('/customers/:id', can('customers.delete'), h((req, res) => {
  run('DELETE FROM customers WHERE id = ?', req.params.id);
  audit(req.user.id, 'customer.delete', 'customer', toInt(req.params.id));
  res.json({ ok: true });
}));

/* ----------------------------- Suppliers ---------------------------- */

router.get('/suppliers', can('suppliers.manage'), h((_req, res) => {
  res.json(all(
    `SELECT s.*, (SELECT COUNT(*) FROM purchase_orders po WHERE po.supplier_id = s.id) AS order_count,
            (SELECT COALESCE(SUM(total_cost_cents),0) FROM purchase_orders po WHERE po.supplier_id = s.id AND po.status = 'received') AS purchased_cents
     FROM suppliers s ORDER BY s.name`,
  ));
}));

router.post('/suppliers', can('suppliers.manage'), h((req, res) => {
  requireFields(req.body, ['name']);
  const b = req.body;
  const r = run('INSERT INTO suppliers (name, contact_name, phone, email, address) VALUES (?,?,?,?,?)', b.name, b.contact_name || null, b.phone || null, b.email || null, b.address || null);
  audit(req.user.id, 'supplier.create', 'supplier', Number(r.lastInsertRowid));
  res.status(201).json(get('SELECT * FROM suppliers WHERE id = ?', r.lastInsertRowid));
}));

router.put('/suppliers/:id', can('suppliers.manage'), h((req, res) => {
  const s = get('SELECT * FROM suppliers WHERE id = ?', req.params.id);
  if (!s) throw new HttpError(404, 'Supplier not found');
  const b = { ...s, ...req.body };
  run('UPDATE suppliers SET name=?, contact_name=?, phone=?, email=?, address=? WHERE id = ?', b.name, b.contact_name, b.phone, b.email, b.address, s.id);
  res.json(get('SELECT * FROM suppliers WHERE id = ?', s.id));
}));

router.delete('/suppliers/:id', can('suppliers.manage'), h((req, res) => {
  run('DELETE FROM suppliers WHERE id = ?', req.params.id);
  res.json({ ok: true });
}));

/* -------------------------- Purchase orders ------------------------- */

function getPo(id) {
  const po = get(
    `SELECT po.*, s.name AS supplier_name, u.full_name AS created_by_name FROM purchase_orders po
     LEFT JOIN suppliers s ON s.id = po.supplier_id LEFT JOIN users u ON u.id = po.created_by WHERE po.id = ?`, id,
  );
  if (po) {
    po.items = all(
      `SELECT i.*, p.name AS product_name, p.sku, p.unit FROM purchase_order_items i JOIN products p ON p.id = i.product_id WHERE i.po_id = ?`, po.id,
    );
  }
  return po;
}

router.get('/purchase-orders', can('suppliers.manage'), h((_req, res) => {
  res.json(all(
    `SELECT po.*, s.name AS supplier_name, (SELECT COUNT(*) FROM purchase_order_items WHERE po_id = po.id) AS line_count
     FROM purchase_orders po LEFT JOIN suppliers s ON s.id = po.supplier_id ORDER BY po.id DESC LIMIT 200`,
  ));
}));

router.get('/purchase-orders/:id', can('suppliers.manage'), h((req, res) => {
  const po = getPo(req.params.id);
  if (!po) throw new HttpError(404, 'Purchase order not found');
  res.json(po);
}));

router.post('/purchase-orders', can('suppliers.manage'), h((req, res) => {
  const items = Array.isArray(req.body.items) ? req.body.items.filter((i) => toNum(i.qty) > 0) : [];
  if (!items.length) throw new HttpError(400, 'Add at least one item');
  const id = tx(() => {
    const total = items.reduce((s, i) => s + Math.round(toNum(i.qty) * toInt(i.cost_cents)), 0);
    const r = run(
      'INSERT INTO purchase_orders (number, supplier_id, status, notes, total_cost_cents, created_by) VALUES (?,?,?,?,?,?)',
      `TMP${Date.now()}`, req.body.supplier_id || null, 'ordered', req.body.notes || null, total, req.user.id,
    );
    const poId = Number(r.lastInsertRowid);
    run('UPDATE purchase_orders SET number = ? WHERE id = ?', `PO${1000 + poId}`, poId);
    for (const i of items) run('INSERT INTO purchase_order_items (po_id, product_id, qty, cost_cents) VALUES (?,?,?,?)', poId, i.product_id, toNum(i.qty), toInt(i.cost_cents));
    audit(req.user.id, 'po.create', 'purchase_order', poId, { total_cents: total });
    return poId;
  });
  res.status(201).json(getPo(id));
}));

router.post('/purchase-orders/:id/receive', can('suppliers.manage'), h((req, res) => {
  const po = getPo(req.params.id);
  if (!po) throw new HttpError(404, 'Purchase order not found');
  if (po.status !== 'ordered' && po.status !== 'draft') throw new HttpError(409, `This order is already ${po.status}`);
  tx(() => {
    for (const i of po.items) {
      moveStock(i.product_id, i.qty, 'purchase', { reference: po.number, userId: req.user.id });
      if (req.body.update_cost !== false) run('UPDATE products SET cost_cents = ? WHERE id = ?', i.cost_cents, i.product_id);
    }
    run("UPDATE purchase_orders SET status = 'received', received_at = datetime('now','localtime') WHERE id = ?", po.id);
    audit(req.user.id, 'po.receive', 'purchase_order', po.id);
  });
  res.json(getPo(po.id));
}));

router.post('/purchase-orders/:id/cancel', can('suppliers.manage'), h((req, res) => {
  const po = getPo(req.params.id);
  if (!po) throw new HttpError(404, 'Purchase order not found');
  if (po.status === 'received') throw new HttpError(409, 'Received orders cannot be cancelled');
  run("UPDATE purchase_orders SET status = 'cancelled' WHERE id = ?", po.id);
  audit(req.user.id, 'po.cancel', 'purchase_order', po.id);
  res.json(getPo(po.id));
}));

/* ------------------------------- Users ------------------------------ */

const USER_COLS = 'id, username, full_name, email, role, active, last_login_at, created_at, (pin_hash IS NOT NULL) AS has_pin';

function assertPinFree(pin, exceptId = 0) {
  const others = all('SELECT id, pin_hash FROM users WHERE pin_hash IS NOT NULL AND id != ?', exceptId);
  if (others.some((u) => bcrypt.compareSync(pin, u.pin_hash))) throw new HttpError(409, 'That PIN is already used by another user');
}

router.get('/users', can('users.manage'), h((_req, res) => {
  res.json(all(
    `SELECT ${USER_COLS},
       (SELECT COUNT(*) FROM sales s WHERE s.user_id = users.id AND date(s.created_at) = date('now','localtime')) AS sales_today
     FROM users ORDER BY active DESC, role, full_name`,
  ));
}));

router.post('/users', can('users.manage'), h((req, res) => {
  requireFields(req.body, ['username', 'full_name', 'role', 'password']);
  const b = req.body;
  if (!['admin', 'manager', 'cashier'].includes(b.role)) throw new HttpError(400, 'Invalid role');
  if (String(b.password).length < 6) throw new HttpError(400, 'Passwords need at least 6 characters');
  let pinHash = null;
  if (b.pin) {
    if (!/^\d{4,6}$/.test(String(b.pin))) throw new HttpError(400, 'PINs are 4 to 6 digits');
    assertPinFree(String(b.pin));
    pinHash = bcrypt.hashSync(String(b.pin), 10);
  }
  const r = run(
    'INSERT INTO users (username, full_name, email, role, password_hash, pin_hash) VALUES (?,?,?,?,?,?)',
    b.username.trim(), b.full_name.trim(), b.email || null, b.role, bcrypt.hashSync(String(b.password), 10), pinHash,
  );
  audit(req.user.id, 'user.create', 'user', Number(r.lastInsertRowid), { username: b.username, role: b.role });
  res.status(201).json(get(`SELECT ${USER_COLS} FROM users WHERE id = ?`, r.lastInsertRowid));
}));

router.put('/users/:id', can('users.manage'), h((req, res) => {
  const u = get('SELECT * FROM users WHERE id = ?', req.params.id);
  if (!u) throw new HttpError(404, 'User not found');
  const b = { ...u, ...req.body };
  if (!['admin', 'manager', 'cashier'].includes(b.role)) throw new HttpError(400, 'Invalid role');
  if (u.id === req.user.id && (b.role !== 'admin' || !b.active)) throw new HttpError(400, 'You cannot demote or deactivate yourself');
  run('UPDATE users SET full_name=?, email=?, role=?, active=? WHERE id = ?', b.full_name, b.email, b.role, b.active ? 1 : 0, u.id);
  if (req.body.password) {
    if (String(req.body.password).length < 6) throw new HttpError(400, 'Passwords need at least 6 characters');
    run('UPDATE users SET password_hash = ? WHERE id = ?', bcrypt.hashSync(String(req.body.password), 10), u.id);
  }
  if (req.body.pin) {
    if (!/^\d{4,6}$/.test(String(req.body.pin))) throw new HttpError(400, 'PINs are 4 to 6 digits');
    assertPinFree(String(req.body.pin), u.id);
    run('UPDATE users SET pin_hash = ? WHERE id = ?', bcrypt.hashSync(String(req.body.pin), 10), u.id);
  }
  audit(req.user.id, 'user.update', 'user', u.id, { role: b.role, active: !!b.active });
  res.json(get(`SELECT ${USER_COLS} FROM users WHERE id = ?`, u.id));
}));

export default router;
