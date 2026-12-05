/**
 * Starter and demo data for Codexus POS.
 *
 *   npm run seed            reset the database and load the full demo store
 *   SEED_DEMO=false         only create the starter admin account on first run
 */
import fs from 'node:fs';
import bcrypt from 'bcryptjs';
import { fileURLToPath } from 'node:url';
import { config } from './config.js';
import { openDb, run, get, tx, moveStock, nowLocal, getSettings } from './db/index.js';
import { createSale, refundSale } from './services/sales.js';
import { computeCart } from '../../shared/pricing.js';

// Deterministic random numbers so every demo install looks the same
let s0 = 20261205;
const rand = () => {
  s0 = (s0 * 1664525 + 1013904223) % 4294967296;
  return s0 / 4294967296;
};
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (a, b) => a + Math.floor(rand() * (b - a + 1));
const weighted = (items, key = 'w') => {
  const total = items.reduce((s, i) => s + i[key], 0);
  let r = rand() * total;
  for (const i of items) if ((r -= i[key]) <= 0) return i;
  return items[items.length - 1];
};

const USERS = [
  { username: 'admin', full_name: 'Dilan Perera', role: 'admin', password: 'admin123', pin: '1111', email: 'dilan@codexus.tech' },
  { username: 'manager', full_name: 'Nimali Fernando', role: 'manager', password: 'manager123', pin: '2222', email: 'nimali@codexus.tech' },
  { username: 'cashier', full_name: 'Amara Silva', role: 'cashier', password: 'cashier123', pin: '3333' },
  { username: 'kasun', full_name: 'Kasun Jayasuriya', role: 'cashier', password: 'cashier123', pin: '4444' },
];

const CATEGORIES = [
  { name: 'Hot Drinks', color: '#B45309', icon: 'coffee' },
  { name: 'Cold Drinks', color: '#0891B2', icon: 'cup-soda' },
  { name: 'Bakery', color: '#D97706', icon: 'croissant' },
  { name: 'Snacks', color: '#DB2777', icon: 'cookie' },
  { name: 'Grocery', color: '#16A34A', icon: 'shopping-basket' },
  { name: 'Fresh Produce', color: '#65A30D', icon: 'apple' },
  { name: 'Household', color: '#7C3AED', icon: 'spray-can' },
  { name: 'Personal Care', color: '#E11D48', icon: 'sparkles' },
  { name: 'Electronics', color: '#2563EB', icon: 'headphones' },
];

// [name, category index, price, cost, popularity, unit, tax]
const PRODUCTS = [
  ['Espresso', 0, 2.5, 0.45, 26], ['Cappuccino', 0, 3.8, 0.8, 34], ['Caffe Latte', 0, 4.2, 0.9, 38], ['Flat White', 0, 4.0, 0.85, 22],
  ['Ceylon Black Tea', 0, 2.2, 0.3, 24], ['Masala Chai', 0, 3.5, 0.6, 18], ['Hot Chocolate', 0, 3.9, 0.9, 12], ['Matcha Latte', 0, 4.8, 1.2, 14],
  ['Iced Americano', 1, 3.6, 0.6, 20], ['Mango Smoothie', 1, 5.5, 1.6, 15], ['Fresh Orange Juice', 1, 4.9, 1.5, 14], ['Sparkling Water 500ml', 1, 1.5, 0.4, 16],
  ['Cola 330ml', 1, 1.8, 0.55, 22], ['Iced Lemon Tea', 1, 3.2, 0.5, 13], ['King Coconut', 1, 2.0, 0.6, 12], ['Cold Brew Bottle', 1, 5.2, 1.4, 9],
  ['Butter Croissant', 2, 2.9, 0.7, 28], ['Chocolate Muffin', 2, 3.2, 0.8, 18], ['Sourdough Loaf', 2, 6.5, 2.0, 10], ['Cinnamon Roll', 2, 3.6, 0.9, 16],
  ['Chicken Sandwich', 2, 6.9, 2.4, 20], ['Veggie Wrap', 2, 6.2, 2.1, 12], ['Fish Bun', 2, 1.8, 0.5, 15], ['Blueberry Cheesecake', 2, 5.4, 1.7, 9],
  ['Potato Chips 150g', 3, 2.6, 1.1, 18], ['Dark Chocolate Bar', 3, 3.4, 1.4, 14], ['Mixed Nuts 200g', 3, 6.8, 3.6, 8], ['Granola Bar', 3, 1.9, 0.7, 15],
  ['Butter Cookies Tin', 3, 8.5, 4.2, 6], ['Popcorn Sea Salt', 3, 2.4, 0.8, 9],
  ['Basmati Rice 5kg', 4, 14.9, 10.5, 7], ['Whole Milk 1L', 4, 1.9, 1.2, 22], ['Free Range Eggs x12', 4, 4.6, 3.1, 14], ['Extra Virgin Olive Oil', 4, 11.5, 7.8, 5],
  ['Pasta Penne 500g', 4, 2.3, 1.2, 9], ['Ceylon Tea Leaves 400g', 4, 7.9, 4.5, 8], ['Brown Sugar 1kg', 4, 2.8, 1.7, 6], ['Greek Yogurt 500g', 4, 4.3, 2.6, 10],
  ['Bananas per kg', 5, 1.6, 0.8, 16, 'kg', 0], ['Avocado', 5, 1.9, 0.9, 10, 'pcs', 0], ['Red Apples per kg', 5, 3.9, 2.2, 10, 'kg', 0], ['Tomatoes per kg', 5, 2.7, 1.3, 9, 'kg', 0],
  ['Fresh Spinach Bunch', 5, 1.4, 0.6, 7, 'pcs', 0], ['Lemons x6', 5, 2.2, 1.0, 6, 'pack', 0],
  ['Dishwashing Liquid', 6, 3.4, 1.8, 7], ['Laundry Detergent 2L', 6, 12.9, 7.9, 5], ['Paper Towels x4', 6, 5.8, 3.2, 6], ['Trash Bags x30', 6, 4.5, 2.2, 5],
  ['Glass Cleaner', 6, 3.9, 1.9, 3], ['LED Bulb 9W', 6, 4.2, 1.9, 4],
  ['Shampoo 400ml', 7, 6.9, 3.6, 6], ['Toothpaste Mint', 7, 3.2, 1.5, 9], ['Hand Sanitizer', 7, 2.9, 1.1, 8], ['Body Lotion', 7, 8.4, 4.2, 4],
  ['Face Wash Gel', 7, 7.5, 3.4, 4], ['Sunscreen SPF50', 7, 12.5, 6.2, 3],
  ['USB C Cable 1m', 8, 9.9, 3.1, 6], ['Wireless Earbuds', 8, 49.0, 24.0, 3], ['Power Bank 10000mAh', 8, 29.9, 14.5, 3], ['AA Batteries x4', 8, 5.6, 2.4, 6],
  ['Phone Charger 20W', 8, 19.9, 8.2, 4], ['Bluetooth Speaker', 8, 39.0, 19.0, 2],
];

const CUSTOMERS = [
  'Sachini Wickramasinghe', 'Ruwan Bandara', 'Emily Carter', 'Tharindu Rajapaksha', 'Priya Nair', 'Mohamed Rizwan', 'Hiroshi Tanaka',
  'Ishara Gunawardena', 'Lucas Martin', 'Chamari Atapattu', 'Sofia Rossi', 'Nuwan Kulasekara', 'Ayesha Fernando', 'Daniel Okafor',
  'Kavindi Senanayake', 'Arjun Mehta', 'Olivia Brown', 'Shehan Dias', 'Fatima Zahra', 'Malith Herath', 'Grace Lee', 'Dinesh Kumar',
  'Hansika Jayawardena', 'Noah Schmidt', 'Rashmi Peiris', 'Chen Wei', 'Lahiru Madushanka', 'Isabella Garcia', 'Pradeep Ranasinghe',
  'Nadeesha Samarakoon', 'James Wilson', 'Anjali Ratnayake', 'Yusuf Hassan', 'Dulani Abeysekera', 'Mia Thompson', 'Ravindu Ekanayake',
  'Hasini Liyanage', 'Ethan Clark', 'Sanduni Weerasinghe', 'Kamal Wijesinghe',
];

const SUPPLIERS = [
  { name: 'Lanka Fresh Distributors', contact_name: 'Sunil Perera', phone: '+94 11 245 1180', email: 'orders@lankafresh.lk', address: 'Peliyagoda, Sri Lanka', cats: [4, 5] },
  { name: 'Island Coffee Roasters', contact_name: 'Maya de Silva', phone: '+94 77 312 4455', email: 'trade@islandcoffee.lk', address: 'Kandy, Sri Lanka', cats: [0, 1] },
  { name: 'Golden Crust Bakery Supply', contact_name: 'Ravi Kumar', phone: '+94 11 278 9900', email: 'sales@goldencrust.lk', address: 'Nugegoda, Sri Lanka', cats: [2, 3] },
  { name: 'CleanHome Wholesale', contact_name: 'Anne Joseph', phone: '+94 11 230 7788', email: 'hello@cleanhome.lk', address: 'Colombo 10, Sri Lanka', cats: [6, 7] },
  { name: 'TechZone Imports', contact_name: 'Kevin Lim', phone: '+65 6123 4567', email: 'b2b@techzone.sg', address: 'Singapore', cats: [8] },
];

function hourWeight(h) {
  const w = { 7: 3, 8: 9, 9: 8, 10: 6, 11: 7, 12: 11, 13: 10, 14: 6, 15: 6, 16: 7, 17: 10, 18: 11, 19: 8, 20: 5, 21: 2 };
  return w[h] || 0;
}

export function seed({ demo = true, reset = false } = {}) {
  if (reset && config.dbFile !== ':memory:') {
    for (const ext of ['', '-wal', '-shm']) fs.rmSync(config.dbFile + ext, { force: true });
  }
  openDb();
  const settings = getSettings();

  tx(() => {
    const userIds = {};
    for (const u of demo ? USERS : USERS.slice(0, 1)) {
      const r = run(
        'INSERT INTO users (username, full_name, email, role, password_hash, pin_hash) VALUES (?,?,?,?,?,?)',
        u.username, u.full_name, u.email || null, u.role, bcrypt.hashSync(u.password, 8), bcrypt.hashSync(u.pin, 8),
      );
      userIds[u.username] = Number(r.lastInsertRowid);
    }
    if (!demo) return;

    const catIds = CATEGORIES.map((c, i) => Number(run('INSERT INTO categories (name, color, icon, sort_order) VALUES (?,?,?,?)', c.name, c.color, c.icon, i).lastInsertRowid));

    const products = PRODUCTS.map(([name, ci, price, cost, w, unit = 'pcs', tax = 8], i) => {
      const sku = `${CATEGORIES[ci].name.replace(/[^A-Z]/g, '').padEnd(2, 'X')}${String(1001 + i)}`;
      const barcode = `479${String(100000000 + i * 7919).slice(0, 9)}${(i * 3) % 10}`;
      const id = Number(run(
        `INSERT INTO products (sku, barcode, name, category_id, price_cents, cost_cents, tax_rate, unit, low_stock, favorite, stock)
         VALUES (?,?,?,?,?,?,?,?,?,?,0)`,
        sku, barcode, name, catIds[ci], Math.round(price * 100), Math.round(cost * 100), tax, unit, ci >= 6 ? 4 : 10, w >= 24 ? 1 : 0,
      ).lastInsertRowid);
      return { id, name, ci, w, unit };
    });

    const customerIds = CUSTOMERS.map((name, i) => Number(run(
      'INSERT INTO customers (name, phone, email, created_at) VALUES (?,?,?,?)',
      name, `+94 7${between(0, 8)} ${between(100, 999)} ${between(1000, 9999)}`,
      `${name.toLowerCase().replace(/[^a-z]+/g, '.')}@mail.com`, nowLocal(new Date(Date.now() - (120 - i) * 864e5)),
    ).lastInsertRowid));

    const supplierIds = SUPPLIERS.map((s) => Number(run(
      'INSERT INTO suppliers (name, contact_name, phone, email, address) VALUES (?,?,?,?,?)', s.name, s.contact_name, s.phone, s.email, s.address,
    ).lastInsertRowid));

    // Plan 90 days of sales first so opening stock can be sized correctly
    const plan = [];
    const today = new Date();
    for (let d = 89; d >= 0; d--) {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - d);
      const dow = day.getDay();
      const growth = 1 + (89 - d) / 140; // the business grows over time
      const weekend = dow === 0 || dow === 6 ? 1.3 : 1;
      const count = Math.round(between(30, 46) * growth * weekend);
      for (let n = 0; n < count; n++) {
        const hours = Object.keys({ 7: 0, 8: 0, 9: 0, 10: 0, 11: 0, 12: 0, 13: 0, 14: 0, 15: 0, 16: 0, 17: 0, 18: 0, 19: 0, 20: 0, 21: 0 }).map((h) => ({ h: Number(h), w: hourWeight(Number(h)) }));
        const hour = weighted(hours).h;
        const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, between(0, 59), between(0, 59));
        if (at > today) continue;
        const lineCount = weighted([{ n: 1, w: 30 }, { n: 2, w: 32 }, { n: 3, w: 20 }, { n: 4, w: 10 }, { n: 5, w: 5 }, { n: 7, w: 3 }]).n;
        const morning = hour < 11;
        const lines = new Map();
        for (let l = 0; l < lineCount; l++) {
          const pool = products.map((p) => ({ ...p, w: p.w * (morning && p.ci <= 2 ? 2 : 1) }));
          const p = weighted(pool);
          const qty = p.unit === 'kg' ? Number((0.5 + rand() * 1.5).toFixed(2)) : rand() < 0.82 ? 1 : between(2, 3);
          lines.set(p.id, (lines.get(p.id) || 0) + qty);
        }
        const user = hour < 15 ? (rand() < 0.75 ? 'cashier' : 'manager') : (rand() < 0.75 ? 'kasun' : 'manager');
        plan.push({ at, user, items: [...lines].map(([product_id, qty]) => ({ product_id, qty })) });
      }
    }
    plan.sort((a, b) => a.at - b.at);

    // Opening stock: what will be sold plus a healthy buffer, with a few deliberately low items
    const sold = new Map();
    for (const s of plan) for (const it of s.items) sold.set(it.product_id, (sold.get(it.product_id) || 0) + it.qty);
    const lowIds = new Set([products[7].id, products[15].id, products[29].id, products[42].id, products[49].id, products[58].id, products[61].id]);
    const openAt = nowLocal(new Date(today.getTime() - 91 * 864e5));
    for (const p of products) {
      const finalStock = lowIds.has(p.id) ? between(0, 3) : between(18, 140);
      const opening = Number(((sold.get(p.id) || 0) + finalStock).toFixed(2));
      moveStock(p.id, opening, 'initial', { userId: userIds.admin, note: 'Opening stock', at: openAt });
    }

    // Shifts and sales
    const shiftKey = new Map();
    const shiftFor = (user, at) => {
      const key = `${user}|${at.toDateString()}|${at.getHours() < 15 ? 'am' : 'pm'}`;
      if (!shiftKey.has(key)) {
        const openTime = new Date(at.getFullYear(), at.getMonth(), at.getDate(), at.getHours() < 15 ? 7 : 14, 45);
        const r = run('INSERT INTO shifts (user_id, opening_float_cents, opened_at) VALUES (?,?,?)', userIds[user], 15000, nowLocal(openTime));
        shiftKey.set(key, { id: Number(r.lastInsertRowid), close: new Date(openTime.getTime() + 7.5 * 3600e3), user });
      }
      return shiftKey.get(key).id;
    };

    for (const s of plan) {
      const roll = rand();
      const customer_id = rand() < 0.42 ? pick(customerIds) : null;
      const sale = {
        items: s.items,
        customer_id,
        order_discount: rand() < 0.06 ? { type: 'percent', value: pick([5, 10, 15]) } : null,
        payments: [],
      };
      // We need the total to build payments, so run the pricing through createSale with an overpay strategy
      const method = roll < 0.5 ? 'card' : roll < 0.84 ? 'cash' : roll < 0.98 ? 'mobile' : 'split';
      const user = { id: userIds[s.user] };
      const at = nowLocal(s.at);
      const shiftId = shiftFor(s.user, s.at);
      const estimate = s.items.reduce((sum, it) => {
        const row = get('SELECT price_cents, tax_rate FROM products WHERE id = ?', it.product_id);
        return sum + Math.round(row.price_cents * it.qty * (1 + row.tax_rate / 100)) + 2;
      }, 0);
      if (method === 'cash') {
        const rounded = Math.ceil(estimate / 500) * 500;
        sale.payments = [{ method: 'cash', amount_cents: rand() < 0.3 ? Math.ceil(estimate / 100) * 100 : rounded }];
      } else {
        sale.payments = [{ method: '__exact__', amount_cents: 0 }];
      }
      sale.__method = method;
      createSeedSale(sale, user, { at, shiftId, settings });
    }

    // Close all past shifts with realistic counts, keep the newest afternoon shift open
    const nowTs = Date.now();
    for (const sh of shiftKey.values()) {
      if (sh.close.getTime() > nowTs - 60 * 60e3) continue;
      const exp = get(
        `SELECT 15000 + COALESCE((SELECT SUM(p.amount_cents) FROM payments p JOIN sales s ON s.id = p.sale_id WHERE s.shift_id = ? AND p.method = 'cash'),0) AS e`,
        sh.id,
      ).e;
      const variance = rand() < 0.8 ? 0 : pick([-500, -200, -100, 100, 300]);
      run(
        "UPDATE shifts SET status = 'closed', closed_at = ?, expected_cash_cents = ?, counted_cash_cents = ? WHERE id = ?",
        nowLocal(sh.close), exp, exp + variance, sh.id,
      );
    }

    // Purchase orders
    for (let i = 0; i < 9; i++) {
      const si = i % SUPPLIERS.length;
      const cands = products.filter((p) => SUPPLIERS[si].cats.includes(p.ci)).slice(0, 5);
      const days = 80 - i * 9;
      const created = nowLocal(new Date(nowTs - days * 864e5));
      const status = i >= 7 ? 'ordered' : 'received';
      let total = 0;
      const lines = cands.map((p) => {
        const row = get('SELECT cost_cents FROM products WHERE id = ?', p.id);
        const qty = between(12, 48);
        total += qty * row.cost_cents;
        return { id: p.id, qty, cost: row.cost_cents };
      });
      const r = run(
        'INSERT INTO purchase_orders (number, supplier_id, status, total_cost_cents, created_by, created_at, received_at) VALUES (?,?,?,?,?,?,?)',
        `TMP${i}`, supplierIds[si], status, total, userIds.manager, created, status === 'received' ? created : null,
      );
      const poId = Number(r.lastInsertRowid);
      run('UPDATE purchase_orders SET number = ? WHERE id = ?', `PO${1000 + poId}`, poId);
      for (const l of lines) run('INSERT INTO purchase_order_items (po_id, product_id, qty, cost_cents) VALUES (?,?,?,?)', poId, l.id, l.qty, l.cost);
    }

    // Held orders ready to recall on the register
    run('INSERT INTO held_orders (user_id, label, payload) VALUES (?,?,?)', userIds.cashier, 'Table 4',
      JSON.stringify({ items: [{ product_id: products[2].id, qty: 2 }, { product_id: products[16].id, qty: 2 }], customer_id: null }));
    run('INSERT INTO held_orders (user_id, label, payload) VALUES (?,?,?)', userIds.kasun, 'Ruwan (pickup)',
      JSON.stringify({ items: [{ product_id: products[30].id, qty: 1 }, { product_id: products[31].id, qty: 2 }], customer_id: customerIds[1] }));
  });

  if (demo) {
    // A couple of refunds today for realism
    const admin = get("SELECT id FROM users WHERE username = 'manager'");
    const recent = get("SELECT id FROM sales WHERE date(created_at) = date('now','localtime') ORDER BY id LIMIT 1 OFFSET 3");
    if (recent) refundSale(recent.id, { reason: 'Customer changed mind', method: 'card' }, admin);
    const stats = get('SELECT COUNT(*) AS n, SUM(total_cents) AS t FROM sales');
    console.log(`[codexus-pos] Demo store ready: ${stats.n} sales over 90 days, ${PRODUCTS.length} products, ${CUSTOMERS.length} customers.`);
  }
  console.log('[codexus-pos] Sign in with admin / admin123 (PIN 1111). Change this password after your first login.');
}

/** Seed helper: resolves exact card or mobile payments once the total is known. */
function createSeedSale(sale, user, opts) {
  const method = sale.__method;
  delete sale.__method;
  if (method !== 'cash') {
    // Price the cart first so card and mobile payments match the total exactly
    const total = previewTotal(sale, opts.settings);
    if (method === 'split') {
      const part = Math.round(total * 0.4);
      sale.payments = [{ method: 'cash', amount_cents: part }, { method: 'card', amount_cents: total - part }];
    } else {
      sale.payments = [{ method, amount_cents: total }];
    }
  }
  return createSale(sale, user, { ...opts, skipStockCheck: true });
}

function previewTotal(sale, settings) {
  const lines = sale.items.map((it) => {
    const p = get('SELECT price_cents, tax_rate FROM products WHERE id = ?', it.product_id);
    return { price_cents: p.price_cents, tax_rate: p.tax_rate, qty: it.qty };
  });
  return computeCart(lines, { orderDiscount: sale.order_discount, taxInclusive: settings.tax_inclusive === 'true' }).total_cents;
}

// CLI entry
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const reset = process.argv.includes('--reset');
  const demo = !process.argv.includes('--minimal');
  seed({ demo, reset });
}
