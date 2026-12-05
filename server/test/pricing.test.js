import test from 'node:test';
import assert from 'node:assert/strict';
import { computeCart, resolveDiscount } from '../../shared/pricing.js';

test('simple cart with tax', () => {
  const c = computeCart([
    { price_cents: 420, qty: 2, tax_rate: 8 },
    { price_cents: 290, qty: 1, tax_rate: 8 },
  ]);
  assert.equal(c.subtotal_cents, 1130);
  assert.equal(c.tax_cents, 90);
  assert.equal(c.total_cents, 1220);
  assert.equal(c.item_count, 3);
});

test('line and order discounts are allocated without losing a cent', () => {
  const c = computeCart(
    [
      { price_cents: 333, qty: 1, tax_rate: 0, discount: { type: 'amount', value: 33 } },
      { price_cents: 333, qty: 1, tax_rate: 0 },
      { price_cents: 334, qty: 1, tax_rate: 0 },
    ],
    { orderDiscount: { type: 'percent', value: 10 } },
  );
  assert.equal(c.line_discount_cents, 33);
  assert.equal(c.order_discount_cents, 97);
  assert.equal(c.discount_cents, 130);
  assert.equal(c.total_cents, 1000 - 130);
  assert.equal(c.lines.reduce((s, l) => s + l.discount_cents, 0), 130);
});

test('discounts never exceed the amount they apply to', () => {
  assert.equal(resolveDiscount({ type: 'amount', value: 5000 }, 1200), 1200);
  assert.equal(resolveDiscount({ type: 'percent', value: 150 }, 1000), 1000);
  assert.equal(resolveDiscount({ type: 'percent', value: -5 }, 1000), 0);
});

test('tax inclusive pricing extracts tax from the price', () => {
  const c = computeCart([{ price_cents: 1080, qty: 1, tax_rate: 8 }], { taxInclusive: true });
  assert.equal(c.total_cents, 1080);
  assert.equal(c.tax_cents, 80);
});

test('fractional quantities for weighed items', () => {
  const c = computeCart([{ price_cents: 390, qty: 1.25, tax_rate: 0 }]);
  assert.equal(c.total_cents, 488);
});
