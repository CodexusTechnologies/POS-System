import { computeCart } from '../../../shared/pricing.js';
import { all, get, run, tx, getSettings, moveStock, audit } from '../db/index.js';
import { HttpError } from '../middleware/errors.js';

const METHODS = ['cash', 'card', 'mobile', 'points'];

export function openShiftFor(userId) {
  return get("SELECT * FROM shifts WHERE user_id = ? AND status = 'open' ORDER BY id DESC LIMIT 1", userId);
}

/**
 * Create a completed sale. Prices always come from the database, never the client.
 * @param {object} input { items: [{product_id, qty, discount}], order_discount, customer_id, payments, note }
 * @param {object} user  the cashier
 * @param {object} opts  { at } optional timestamp (used by the demo seeder)
 */
export function createSale(input, user, opts = {}) {
  const settings = opts.settings || getSettings();
  const items = Array.isArray(input.items) ? input.items : [];
  if (!items.length) throw new HttpError(400, 'The cart is empty');

  return tx(() => {
    const lines = items.map((it) => {
      const qty = Number(it.qty);
      if (!Number.isFinite(qty) || qty <= 0) throw new HttpError(400, 'Quantities must be greater than zero');
      const p = get('SELECT * FROM products WHERE id = ?', it.product_id);
      if (!p || !p.active) throw new HttpError(400, `Product ${it.product_id} is not available`);
      if (p.track_stock && settings.allow_negative_stock !== 'true' && p.stock < qty && !opts.skipStockCheck) {
        throw new HttpError(409, `Only ${p.stock} ${p.unit} of ${p.name} left in stock`);
      }
      return { product: p, qty, price_cents: p.price_cents, tax_rate: p.tax_rate, discount: it.discount || null };
    });

    const cart = computeCart(lines, {
      orderDiscount: input.order_discount || null,
      taxInclusive: settings.tax_inclusive === 'true',
    });

    // Customer and loyalty
    let customer = null;
    if (input.customer_id) {
      customer = get('SELECT * FROM customers WHERE id = ?', input.customer_id);
      if (!customer) throw new HttpError(400, 'Customer not found');
    }

    // Payments
    const payments = (Array.isArray(input.payments) ? input.payments : [])
      .map((p) => ({ method: p.method, amount_cents: Math.round(Number(p.amount_cents) || 0), reference: p.reference || null }))
      .filter((p) => p.amount_cents > 0);
    if (!payments.length) throw new HttpError(400, 'Add at least one payment');
    for (const p of payments) {
      if (!METHODS.includes(p.method)) throw new HttpError(400, `Unknown payment method ${p.method}`);
    }
    const paid = payments.reduce((s, p) => s + p.amount_cents, 0);
    const nonCash = payments.filter((p) => p.method !== 'cash').reduce((s, p) => s + p.amount_cents, 0);
    if (paid < cart.total_cents) throw new HttpError(400, 'The payment does not cover the total');
    if (nonCash > cart.total_cents) throw new HttpError(400, 'Card, mobile and points payments cannot exceed the total');
    const change = paid - cart.total_cents;

    const pointValue = Math.max(1, Number(settings.loyalty_point_value_cents) || 1);
    const pointsPaid = payments.filter((p) => p.method === 'points').reduce((s, p) => s + p.amount_cents, 0);
    const pointsRedeemed = Math.ceil(pointsPaid / pointValue);
    if (pointsRedeemed > 0) {
      if (!customer) throw new HttpError(400, 'Attach a customer to pay with loyalty points');
      if (customer.loyalty_points < pointsRedeemed) throw new HttpError(400, 'The customer does not have enough points');
    }
    const loyaltyOn = settings.loyalty_enabled === 'true';
    const earnPerUnit = Number(settings.loyalty_earn_per_unit) || 0;
    const pointsEarned = customer && loyaltyOn ? Math.floor(((cart.total_cents - pointsPaid) / 100) * earnPerUnit) : 0;

    // Shift
    const shift = opts.shiftId ? { id: opts.shiftId } : openShiftFor(user.id);
    if (!shift && settings.require_shift === 'true' && !opts.at) {
      throw new HttpError(409, 'Open a shift before making sales');
    }

    const at = opts.at || null;
    const cols = 'user_id, customer_id, shift_id, subtotal_cents, discount_cents, tax_cents, total_cents, paid_cents, change_cents, points_earned, points_redeemed, note, number';
    const vals = [
      user.id, customer?.id ?? null, shift?.id ?? null, cart.subtotal_cents, cart.discount_cents, cart.tax_cents,
      cart.total_cents, paid, change, pointsEarned, pointsRedeemed, input.note || null, `TMP${Date.now()}${Math.random()}`,
    ];
    const res = at
      ? run(`INSERT INTO sales (${cols}, created_at) VALUES (${vals.map(() => '?').join(',')}, ?)`, ...vals, at)
      : run(`INSERT INTO sales (${cols}) VALUES (${vals.map(() => '?').join(',')})`, ...vals);
    const saleId = Number(res.lastInsertRowid);
    const number = String(100000 + saleId);
    run('UPDATE sales SET number = ? WHERE id = ?', number, saleId);

    const insItem = 'INSERT INTO sale_items (sale_id, product_id, name, sku, qty, unit_price_cents, cost_cents, discount_cents, tax_rate, tax_cents, total_cents) VALUES (?,?,?,?,?,?,?,?,?,?,?)';
    cart.lines.forEach((l) => {
      run(insItem, saleId, l.product.id, l.product.name, l.product.sku, l.qty, l.price_cents, l.product.cost_cents, l.discount_cents, l.tax_rate, l.tax_cents, l.total_cents);
      if (l.product.track_stock) moveStock(l.product.id, -l.qty, 'sale', { reference: number, userId: user.id, at });
    });

    for (const p of payments) {
      // Record cash net of change so drawer totals stay correct
      const amount = p.method === 'cash' ? p.amount_cents - change : p.amount_cents;
      if (amount <= 0) continue;
      if (at) run('INSERT INTO payments (sale_id, method, amount_cents, reference, created_at) VALUES (?,?,?,?,?)', saleId, p.method, amount, p.reference, at);
      else run('INSERT INTO payments (sale_id, method, amount_cents, reference) VALUES (?,?,?,?)', saleId, p.method, amount, p.reference);
    }

    if (customer) {
      run(
        'UPDATE customers SET loyalty_points = loyalty_points + ? - ?, total_spent_cents = total_spent_cents + ?, visits = visits + 1, last_visit_at = ? WHERE id = ?',
        pointsEarned, pointsRedeemed, cart.total_cents, at || new Date().toISOString().slice(0, 19).replace('T', ' '), customer.id,
      );
    }

    if (!opts.at) audit(user.id, 'sale.create', 'sale', saleId, { number, total_cents: cart.total_cents });
    return getSale(saleId);
  });
}

export function getSale(id) {
  const sale = get(
    `SELECT s.*, u.full_name AS cashier_name, c.name AS customer_name, c.phone AS customer_phone, c.loyalty_points AS customer_points
     FROM sales s LEFT JOIN users u ON u.id = s.user_id LEFT JOIN customers c ON c.id = s.customer_id
     WHERE s.id = ? OR s.number = ?`,
    id, String(id),
  );
  if (!sale) return null;
  sale.items = all('SELECT * FROM sale_items WHERE sale_id = ? ORDER BY id', sale.id);
  sale.payments = all('SELECT * FROM payments WHERE sale_id = ? ORDER BY id', sale.id);
  sale.refunds = all(
    'SELECT r.*, u.full_name AS user_name FROM refunds r LEFT JOIN users u ON u.id = r.user_id WHERE r.sale_id = ? ORDER BY r.id',
    sale.id,
  );
  return sale;
}

/**
 * Refund some or all items of a sale.
 * @param {number} saleId
 * @param {{ items: Array<{sale_item_id:number, qty:number}>, reason?:string, method?:string, restock?:boolean }} input
 */
export function refundSale(saleId, input, user) {
  return tx(() => {
    const sale = getSale(saleId);
    if (!sale) throw new HttpError(404, 'Sale not found');
    if (sale.status === 'refunded') throw new HttpError(409, 'This sale has already been fully refunded');

    const requested = Array.isArray(input.items) && input.items.length
      ? input.items
      : sale.items.map((i) => ({ sale_item_id: i.id, qty: i.qty - i.refunded_qty }));

    let amount = 0;
    const rows = [];
    for (const r of requested) {
      const item = sale.items.find((i) => i.id === Number(r.sale_item_id));
      if (!item) throw new HttpError(400, 'Item does not belong to this sale');
      const qty = Number(r.qty);
      if (!(qty > 0)) continue;
      const available = item.qty - item.refunded_qty;
      if (qty > available + 1e-9) throw new HttpError(400, `Only ${available} of ${item.name} can be refunded`);
      const value = Math.round((item.total_cents * qty) / item.qty);
      amount += value;
      rows.push({ item, qty, value });
    }
    if (!rows.length) throw new HttpError(400, 'Select at least one item to refund');

    const shift = openShiftFor(user.id);
    const method = ['cash', 'card', 'mobile', 'points'].includes(input.method) ? input.method : 'cash';
    const res = run(
      'INSERT INTO refunds (sale_id, user_id, method, reason, amount_cents, shift_id) VALUES (?,?,?,?,?,?)',
      sale.id, user.id, method, input.reason || null, amount, shift?.id ?? null,
    );
    const refundId = Number(res.lastInsertRowid);
    for (const { item, qty, value } of rows) {
      run('INSERT INTO refund_items (refund_id, sale_item_id, qty, amount_cents) VALUES (?,?,?,?)', refundId, item.id, qty, value);
      run('UPDATE sale_items SET refunded_qty = refunded_qty + ? WHERE id = ?', qty, item.id);
      if (input.restock !== false && item.product_id) {
        const p = get('SELECT track_stock FROM products WHERE id = ?', item.product_id);
        if (p?.track_stock) moveStock(item.product_id, qty, 'refund', { reference: sale.number, userId: user.id });
      }
    }

    const remaining = get('SELECT SUM(qty - refunded_qty) AS left FROM sale_items WHERE sale_id = ?', sale.id).left;
    const status = remaining <= 1e-9 ? 'refunded' : 'partially_refunded';
    run('UPDATE sales SET status = ?, refunded_cents = refunded_cents + ? WHERE id = ?', status, amount, sale.id);
    if (sale.customer_id) {
      run('UPDATE customers SET total_spent_cents = MAX(0, total_spent_cents - ?) WHERE id = ?', amount, sale.customer_id);
    }
    audit(user.id, 'sale.refund', 'sale', sale.id, { number: sale.number, amount_cents: amount, reason: input.reason || null });
    return getSale(sale.id);
  });
}
