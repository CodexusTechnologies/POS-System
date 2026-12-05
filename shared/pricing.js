/**
 * Codexus POS pricing engine.
 *
 * Shared by the server (authoritative totals) and the client (live cart preview)
 * so that the numbers a cashier sees are always the numbers that get saved.
 * All money values are integers in minor units (cents) to avoid floating point drift.
 */

export const round = (n) => Math.round(n + Number.EPSILON * Math.sign(n));

/** Resolve a discount ({ type: 'percent' | 'amount', value }) against a base amount. */
export function resolveDiscount(discount, base) {
  if (!discount || !discount.value || base <= 0) return 0;
  const value = Number(discount.value) || 0;
  if (value <= 0) return 0;
  const amount = discount.type === 'percent' ? round((base * Math.min(value, 100)) / 100) : round(value);
  return Math.max(0, Math.min(amount, base));
}

/**
 * Compute a cart.
 * @param {Array<{price_cents:number, qty:number, tax_rate:number, discount?:object}>} lines
 * @param {{ orderDiscount?: object, taxInclusive?: boolean }} options
 */
export function computeCart(lines, options = {}) {
  const { orderDiscount = null, taxInclusive = false } = options;

  const prepared = lines.map((line) => {
    const qty = Number(line.qty) || 0;
    const gross = round((Number(line.price_cents) || 0) * qty);
    const lineDiscount = resolveDiscount(line.discount, gross);
    return { ...line, qty, gross, lineDiscount, afterLine: gross - lineDiscount };
  });

  const afterLineSum = prepared.reduce((s, l) => s + l.afterLine, 0);
  const orderDiscountTotal = resolveDiscount(orderDiscount, afterLineSum);

  // Allocate the order discount across lines proportionally (largest remainder method)
  const allocations = prepared.map((l) => (afterLineSum > 0 ? (l.afterLine * orderDiscountTotal) / afterLineSum : 0));
  const floored = allocations.map((a) => Math.floor(a));
  let remainder = orderDiscountTotal - floored.reduce((s, a) => s + a, 0);
  const order = allocations
    .map((a, i) => ({ i, frac: a - Math.floor(a) }))
    .sort((a, b) => b.frac - a.frac);
  for (const { i } of order) {
    if (remainder <= 0) break;
    floored[i] += 1;
    remainder -= 1;
  }

  const computed = prepared.map((l, i) => {
    const net = l.afterLine - floored[i];
    const rate = Number(l.tax_rate) || 0;
    let tax;
    let total;
    if (taxInclusive) {
      tax = round(net - net / (1 + rate / 100));
      total = net;
    } else {
      tax = round((net * rate) / 100);
      total = net + tax;
    }
    return {
      ...l,
      discount_cents: l.lineDiscount + floored[i],
      net_cents: net,
      tax_cents: tax,
      total_cents: total,
    };
  });

  const subtotal = computed.reduce((s, l) => s + l.gross, 0);
  const discount = computed.reduce((s, l) => s + l.discount_cents, 0);
  const tax = computed.reduce((s, l) => s + l.tax_cents, 0);
  const total = computed.reduce((s, l) => s + l.total_cents, 0);
  const items = computed.reduce((s, l) => s + l.qty, 0);

  return {
    lines: computed,
    subtotal_cents: subtotal,
    line_discount_cents: prepared.reduce((s, l) => s + l.lineDiscount, 0),
    order_discount_cents: orderDiscountTotal,
    discount_cents: discount,
    tax_cents: tax,
    total_cents: total,
    item_count: items,
  };
}

/** Format minor units as money using Intl. */
export function formatMoney(cents, currency = 'USD', locale = undefined) {
  const value = (Number(cents) || 0) / 100;
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}
