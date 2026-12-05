import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';

process.env.DB_FILE = ':memory:';
process.env.JWT_SECRET = 'test-secret';

const { openDb } = await import('../src/db/index.js');
const { seed } = await import('../src/seed.js');
const { createApp } = await import('../src/app.js');

let server;
let base;
const tokens = {};

async function api(path, { method = 'GET', body, as = 'admin' } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(tokens[as] ? { Authorization: `Bearer ${tokens[as]}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}

before(async () => {
  openDb(':memory:');
  seed({ demo: true });
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${server.address().port}/api`;
  for (const [u, p] of [['admin', 'admin123'], ['cashier', 'cashier123']]) {
    const r = await api('/auth/login', { method: 'POST', body: { username: u, password: p }, as: null });
    assert.equal(r.status, 200);
    tokens[u] = r.data.token;
  }
});

after(() => server?.close());

test('health check responds', async () => {
  const r = await api('/health', { as: null });
  assert.equal(r.data.status, 'ok');
});

test('rejects bad credentials and accepts PIN login', async () => {
  const bad = await api('/auth/login', { method: 'POST', body: { username: 'admin', password: 'nope' }, as: null });
  assert.equal(bad.status, 401);
  const pin = await api('/auth/pin', { method: 'POST', body: { pin: '3333' }, as: null });
  assert.equal(pin.status, 200);
  assert.equal(pin.data.user.role, 'cashier');
});

test('requires authentication for protected routes', async () => {
  const r = await api('/products', { as: null });
  assert.equal(r.status, 401);
});

test('cashiers cannot manage products or view reports', async () => {
  const p = await api('/products', { method: 'POST', body: { name: 'X', price_cents: 100 }, as: 'cashier' });
  assert.equal(p.status, 403);
  const r = await api('/reports/sales', { as: 'cashier' });
  assert.equal(r.status, 403);
});

test('full sale, stock movement and refund flow', async () => {
  const created = await api('/products', {
    method: 'POST',
    body: { name: 'Test Widget', sku: 'TW001', barcode: '999000111', price_cents: 1000, cost_cents: 400, tax_rate: 10, stock: 20 },
  });
  assert.equal(created.status, 201);
  const pid = created.data.id;

  const lookup = await api('/products/lookup/999000111', { as: 'cashier' });
  assert.equal(lookup.data.id, pid);

  const sale = await api('/sales', {
    method: 'POST',
    as: 'cashier',
    body: { items: [{ product_id: pid, qty: 3 }], payments: [{ method: 'cash', amount_cents: 5000 }] },
  });
  assert.equal(sale.status, 201);
  assert.equal(sale.data.total_cents, 3300);
  assert.equal(sale.data.change_cents, 1700);
  assert.equal(sale.data.payments[0].amount_cents, 3300);

  const after1 = await api(`/products/${pid}`);
  assert.equal(after1.data.stock, 17);

  const underpay = await api('/sales', {
    method: 'POST', as: 'cashier',
    body: { items: [{ product_id: pid, qty: 1 }], payments: [{ method: 'card', amount_cents: 100 }] },
  });
  assert.equal(underpay.status, 400);

  const tooMany = await api('/sales', {
    method: 'POST', as: 'cashier',
    body: { items: [{ product_id: pid, qty: 500 }], payments: [{ method: 'card', amount_cents: 999999 }] },
  });
  assert.equal(tooMany.status, 409);

  const denied = await api(`/sales/${sale.data.id}/refund`, { method: 'POST', as: 'cashier', body: {} });
  assert.equal(denied.status, 403);

  const refund = await api(`/sales/${sale.data.id}/refund`, {
    method: 'POST',
    body: { items: [{ sale_item_id: sale.data.items[0].id, qty: 1 }], reason: 'Damaged' },
  });
  assert.equal(refund.status, 200);
  assert.equal(refund.data.status, 'partially_refunded');
  assert.equal(refund.data.refunded_cents, 1100);
  const after2 = await api(`/products/${pid}`);
  assert.equal(after2.data.stock, 18);
});

test('loyalty points are earned and can be redeemed', async () => {
  const c = await api('/customers', { method: 'POST', as: 'cashier', body: { name: 'Loyal Larry', phone: '0700000000' } });
  const product = (await api('/products/lookup/999000111')).data;
  const s1 = await api('/sales', {
    method: 'POST', as: 'cashier',
    body: { customer_id: c.data.id, items: [{ product_id: product.id, qty: 2 }], payments: [{ method: 'card', amount_cents: 2200 }] },
  });
  assert.equal(s1.data.points_earned, 22);
  const s2 = await api('/sales', {
    method: 'POST', as: 'cashier',
    body: {
      customer_id: c.data.id, items: [{ product_id: product.id, qty: 1 }],
      payments: [{ method: 'points', amount_cents: 22 }, { method: 'card', amount_cents: 1078 }],
    },
  });
  assert.equal(s2.status, 201);
  assert.equal(s2.data.points_redeemed, 22);
  const cust = await api(`/customers/${c.data.id}`);
  assert.equal(cust.data.loyalty_points, 10);
});

test('shift open, cash drop and close computes expected cash', async () => {
  const open = await api('/shifts/open', { method: 'POST', as: 'cashier', body: { opening_float_cents: 10000 } });
  assert.equal(open.status, 201);
  const product = (await api('/products/lookup/999000111')).data;
  await api('/sales', { method: 'POST', as: 'cashier', body: { items: [{ product_id: product.id, qty: 1 }], payments: [{ method: 'cash', amount_cents: 2000 }] } });
  await api('/shifts/cash', { method: 'POST', as: 'cashier', body: { type: 'out', amount_cents: 500, reason: 'Milk run' } });
  const close = await api('/shifts/close', { method: 'POST', as: 'cashier', body: { counted_cash_cents: 10600 } });
  assert.equal(close.data.status, 'closed');
  assert.equal(close.data.expected_cash_cents, 10000 + 1100 - 500);
});

test('dashboard and reports return data', async () => {
  const d = await api('/dashboard');
  assert.ok(d.data.days.length > 20);
  assert.ok(d.data.topProducts.length > 0);
  const r = await api('/reports/sales');
  assert.ok(r.data.summary.orders > 100);
  assert.ok(r.data.summary.profit_cents > 0);
  const csv = await api('/reports/export?type=products');
  assert.match(csv.data, /^sku,name,qty_sold/);
});

test('purchase order receiving adds stock', async () => {
  const product = (await api('/products/lookup/999000111')).data;
  const sup = await api('/suppliers', { method: 'POST', body: { name: 'Acme' } });
  const po = await api('/purchase-orders', { method: 'POST', body: { supplier_id: sup.data.id, items: [{ product_id: product.id, qty: 10, cost_cents: 350 }] } });
  assert.equal(po.status, 201);
  const rec = await api(`/purchase-orders/${po.data.id}/receive`, { method: 'POST', body: {} });
  assert.equal(rec.data.status, 'received');
  const p = (await api(`/products/${product.id}`)).data;
  assert.equal(p.stock, product.stock + 10);
  assert.equal(p.cost_cents, 350);
});
