import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Banknote, CreditCard, Smartphone, Gift, Minus, Plus, Trash2, UserPlus, UserRound, X, PauseCircle, History,
  Percent, ScanBarcode, Printer, CheckCircle2, ShoppingCart, Star, Delete, Tag, StickyNote,
} from 'lucide-react';
import { computeCart } from '@shared/pricing.js';
import { useApp } from '../lib/app-context.jsx';
import { get, post, del } from '../lib/api.js';
import { money, toCents, fromCents, num, relative, METHOD_LABELS } from '../lib/format.js';
import { Button, CategoryIcon, Empty, Modal, SearchInput, Segmented, Field, Spinner, Avatar } from '../components/ui.jsx';
import Receipt, { printReceipt } from '../components/Receipt.jsx';

const CART_KEY = 'codexus_cart';
const emptyCart = { items: [], customer: null, orderDiscount: null, note: '', heldOrderId: null };

function loadCart() {
  try { return { ...emptyCart, ...JSON.parse(localStorage.getItem(CART_KEY) || '{}') }; } catch { return emptyCart; }
}

export default function Register() {
  const { settings, toast, refreshShift } = useApp();
  const [products, setProducts] = useState(null);
  const [categories, setCategories] = useState([]);
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState(loadCart);
  const [held, setHeld] = useState([]);
  const [modal, setModal] = useState(null); // pay | customer | line | discount | hold | recall | receipt | note
  const [editLine, setEditLine] = useState(null);
  const [lastSale, setLastSale] = useState(null);
  const searchRef = useRef(null);

  const loadProducts = useCallback(async () => {
    const [p, c] = await Promise.all([get('/products'), get('/categories')]);
    setProducts(p);
    setCategories(c);
  }, []);
  const loadHeld = useCallback(async () => setHeld(await get('/held-orders')), []);

  useEffect(() => { loadProducts(); loadHeld(); }, [loadProducts, loadHeld]);
  useEffect(() => {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch { /* ignore */ }
  }, [cart]);

  const totals = useMemo(() => computeCart(
    cart.items.map((i) => ({ price_cents: i.product.price_cents, tax_rate: i.product.tax_rate, qty: i.qty, discount: i.discount })),
    { orderDiscount: cart.orderDiscount, taxInclusive: settings?.tax_inclusive === 'true' },
  ), [cart, settings]);

  const filtered = useMemo(() => {
    if (!products) return [];
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (category === 'fav' && !p.favorite) return false;
      if (category !== 'all' && category !== 'fav' && p.category_id !== category) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q) || (p.barcode || '').includes(q);
    });
  }, [products, query, category]);

  const addProduct = useCallback((p, qty = 1) => {
    if (p.track_stock && p.stock <= 0 && settings?.allow_negative_stock !== 'true') {
      toast(`${p.name} is out of stock`, 'error');
      return;
    }
    setCart((c) => {
      const existing = c.items.find((i) => i.product.id === p.id);
      const items = existing
        ? c.items.map((i) => (i.product.id === p.id ? { ...i, qty: Number((i.qty + qty).toFixed(3)) } : i))
        : [...c.items, { product: p, qty, discount: null }];
      return { ...c, items };
    });
  }, [settings, toast]);

  const setQty = (id, qty) => setCart((c) => ({
    ...c,
    items: qty <= 0 ? c.items.filter((i) => i.product.id !== id) : c.items.map((i) => (i.product.id === id ? { ...i, qty } : i)),
  }));

  const clearCart = () => setCart(emptyCart);

  async function onSearchKey(e) {
    if (e.key !== 'Enter') return;
    const q = query.trim();
    if (!q) return;
    const exact = products.find((p) => p.barcode === q || p.sku.toLowerCase() === q.toLowerCase());
    if (exact) { addProduct(exact); setQuery(''); return; }
    if (filtered.length === 1) { addProduct(filtered[0]); setQuery(''); return; }
    try {
      const p = await get(`/products/lookup/${encodeURIComponent(q)}`);
      addProduct(p);
      setQuery('');
    } catch {
      if (!filtered.length) toast(`Nothing matches "${q}"`, 'error');
    }
  }

  useEffect(() => {
    const onKey = (e) => {
      if (modal) return;
      if (e.key === 'F2') { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === 'F9' && cart.items.length) { e.preventDefault(); setModal('pay'); }
      if (e.key === 'F8' && cart.items.length) { e.preventDefault(); setModal('hold'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modal, cart.items.length]);

  async function holdOrder(label) {
    await post('/held-orders', {
      label,
      payload: {
        items: cart.items.map((i) => ({ product_id: i.product.id, qty: i.qty, discount: i.discount })),
        customer_id: cart.customer?.id || null,
        order_discount: cart.orderDiscount,
        note: cart.note,
      },
    });
    if (cart.heldOrderId) await del(`/held-orders/${cart.heldOrderId}`);
    clearCart();
    setModal(null);
    loadHeld();
    toast('Order parked. Recall it any time.');
  }

  async function recall(order) {
    const byId = new Map(products.map((p) => [p.id, p]));
    const items = order.payload.items.map((i) => ({ product: byId.get(i.product_id), qty: i.qty, discount: i.discount || null })).filter((i) => i.product);
    let customer = null;
    if (order.payload.customer_id) {
      try { customer = await get(`/customers/${order.payload.customer_id}`); } catch { customer = null; }
    }
    setCart({ items, customer, orderDiscount: order.payload.order_discount || null, note: order.payload.note || '', heldOrderId: order.id });
    setModal(null);
  }

  async function completeSale(payments) {
    const sale = await post('/sales', {
      items: cart.items.map((i) => ({ product_id: i.product.id, qty: i.qty, discount: i.discount })),
      customer_id: cart.customer?.id || null,
      order_discount: cart.orderDiscount,
      note: cart.note || null,
      payments,
      held_order_id: cart.heldOrderId,
    });
    setLastSale(sale);
    clearCart();
    setModal('receipt');
    loadProducts();
    if (cart.heldOrderId) loadHeld();
    refreshShift();
  }

  const catTabs = [{ id: 'all', name: 'All items', icon: 'package', color: '#020181' }, { id: 'fav', name: 'Favorites', icon: 'star', color: '#F59E0B' }, ...categories];

  return (
    <div className="register">
      <section className="register-products">
        <div className="register-toolbar">
          <SearchInput inputRef={searchRef} value={query} onChange={setQuery} onKeyDown={onSearchKey} placeholder="Search products or scan a barcode (F2)" autoFocus className="grow" />
          <div className="scan-hint"><ScanBarcode size={18} /> Scanner ready</div>
        </div>
        <div className="cat-strip">
          {catTabs.map((c) => (
            <button key={c.id} className={`cat-chip ${category === c.id ? 'active' : ''}`} onClick={() => setCategory(c.id)} style={{ '--c': c.color }}>
              {c.icon === 'star' ? <Star size={16} /> : <CategoryIcon name={c.icon} size={16} />}
              {c.name}
            </button>
          ))}
        </div>
        {!products ? <Spinner /> : filtered.length === 0 ? (
          <Empty title="No products found">Try another search or category.</Empty>
        ) : (
          <div className="product-grid">
            {filtered.map((p) => {
              const out = p.track_stock && p.stock <= 0;
              const low = p.track_stock && !out && p.stock <= p.low_stock;
              const inCart = cart.items.find((i) => i.product.id === p.id);
              return (
                <button key={p.id} className={`tile ${out ? 'out' : ''}`} onClick={() => addProduct(p)} style={{ '--c': p.category_color || '#020181' }}>
                  {inCart && <span className="tile-qty">{num(inCart.qty, 2)}</span>}
                  <span className="tile-icon"><CategoryIcon name={p.category_icon} size={22} /></span>
                  <span className="tile-name">{p.name}</span>
                  <span className="tile-foot">
                    <strong>{money(p.price_cents)}</strong>
                    {p.track_stock ? <em className={out ? 'danger' : low ? 'warn' : ''}>{out ? 'Sold out' : `${num(p.stock, 1)} ${p.unit}`}</em> : null}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      <aside className="cart">
        <div className="cart-head">
          <div>
            <h3>Current sale</h3>
            <span className="muted small">{totals.item_count ? `${num(totals.item_count, 2)} items` : 'No items yet'}</span>
          </div>
          <div className="cart-head-actions">
            <button className="chip-btn" onClick={() => setModal('recall')}><History size={16} /> Recall {held.length > 0 && <b>{held.length}</b>}</button>
            <button className="chip-btn danger" onClick={clearCart} disabled={!cart.items.length}><Trash2 size={16} /> Clear</button>
          </div>
        </div>

        {cart.customer ? (
          <div className="cart-customer">
            <Avatar name={cart.customer.name} size={36} />
            <div>
              <strong>{cart.customer.name}</strong>
              <span className="muted small">{cart.customer.phone || 'No phone'} · {num(cart.customer.loyalty_points)} points</span>
            </div>
            <button className="icon-btn" onClick={() => setCart((c) => ({ ...c, customer: null }))} aria-label="Remove customer"><X size={16} /></button>
          </div>
        ) : (
          <button className="cart-add-customer" onClick={() => setModal('customer')}><UserPlus size={18} /> Add customer for loyalty points</button>
        )}

        <div className="cart-lines">
          {cart.items.length === 0 ? (
            <div className="cart-empty">
              <ShoppingCart size={40} />
              <strong>Cart is empty</strong>
              <span className="muted small">Tap a product or scan a barcode to begin</span>
            </div>
          ) : cart.items.map((i, idx) => {
            const line = totals.lines[idx];
            return (
              <div key={i.product.id} className="line">
                <button className="line-main" onClick={() => { setEditLine(i); setModal('line'); }}>
                  <strong>{i.product.name}</strong>
                  <span className="muted small">
                    {money(i.product.price_cents)} each
                    {line.lineDiscount > 0 && <em className="line-disc"> <Tag size={11} /> {i.discount.type === 'percent' ? `${i.discount.value}% off` : `${money(line.lineDiscount)} off`}</em>}
                  </span>
                </button>
                <div className="stepper">
                  <button onClick={() => setQty(i.product.id, Number((i.qty - 1).toFixed(3)))} aria-label="Less"><Minus size={14} /></button>
                  <span>{num(i.qty, 3)}</span>
                  <button onClick={() => setQty(i.product.id, Number((i.qty + 1).toFixed(3)))} aria-label="More"><Plus size={14} /></button>
                </div>
                <strong className="line-total">{money(line.gross - line.lineDiscount)}</strong>
              </div>
            );
          })}
        </div>

        <div className="cart-foot">
          <div className="cart-tools">
            <button className="chip-btn" onClick={() => setModal('discount')} disabled={!cart.items.length}><Percent size={16} /> Discount</button>
            <button className="chip-btn" onClick={() => setModal('note')} disabled={!cart.items.length}><StickyNote size={16} /> Note</button>
            <button className="chip-btn" onClick={() => setModal('hold')} disabled={!cart.items.length}><PauseCircle size={16} /> Hold (F8)</button>
          </div>
          <div className="totals">
            <div><span>Subtotal</span><span>{money(totals.subtotal_cents)}</span></div>
            {totals.discount_cents > 0 && <div className="disc"><span>Discounts</span><span>{money(-totals.discount_cents)}</span></div>}
            <div><span>Tax{settings?.tax_inclusive === 'true' ? ' (included)' : ''}</span><span>{money(totals.tax_cents)}</span></div>
          </div>
          <button className="pay-btn" disabled={!cart.items.length} onClick={() => setModal('pay')}>
            <span>Charge</span>
            <strong>{money(totals.total_cents)}</strong>
            <kbd>F9</kbd>
          </button>
        </div>
      </aside>

      {modal === 'pay' && <PaymentModal total={totals.total_cents} customer={cart.customer} settings={settings} onClose={() => setModal(null)} onComplete={completeSale} />}
      {modal === 'customer' && <CustomerPicker onClose={() => setModal(null)} onPick={(c) => { setCart((x) => ({ ...x, customer: c })); setModal(null); }} />}
      {modal === 'line' && editLine && (
        <LineEditor line={editLine} onClose={() => setModal(null)}
          onSave={(qty, discount) => { setCart((c) => ({ ...c, items: c.items.map((i) => (i.product.id === editLine.product.id ? { ...i, qty, discount } : i)) })); setModal(null); }}
          onRemove={() => { setQty(editLine.product.id, 0); setModal(null); }} />
      )}
      {modal === 'discount' && <DiscountModal value={cart.orderDiscount} subtotal={totals.subtotal_cents - totals.line_discount_cents} onClose={() => setModal(null)} onSave={(d) => { setCart((c) => ({ ...c, orderDiscount: d })); setModal(null); }} />}
      {modal === 'note' && <NoteModal value={cart.note} onClose={() => setModal(null)} onSave={(n) => { setCart((c) => ({ ...c, note: n })); setModal(null); }} />}
      {modal === 'hold' && <HoldModal onClose={() => setModal(null)} onHold={holdOrder} defaultLabel={cart.customer?.name || ''} />}
      {modal === 'recall' && <RecallModal held={held} products={products || []} onClose={() => setModal(null)} onRecall={recall} onDelete={async (id) => { await del(`/held-orders/${id}`); loadHeld(); }} />}
      {modal === 'receipt' && lastSale && <ReceiptModal sale={lastSale} onClose={() => { setModal(null); searchRef.current?.focus(); }} />}
    </div>
  );
}

/* ------------------------------ Payment ------------------------------ */

const METHOD_ICONS = { cash: Banknote, card: CreditCard, mobile: Smartphone, points: Gift };

export function PaymentModal({ total, customer, settings, onClose, onComplete }) {
  const [payments, setPayments] = useState([]);
  const paid = payments.reduce((s, p) => s + p.amount_cents, 0);
  const remaining = Math.max(0, total - paid);
  const change = Math.max(0, paid - total);
  const [amount, setAmount] = useState(fromCents(total));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fresh, setFresh] = useState(true);

  useEffect(() => { setAmount(fromCents(remaining)); setFresh(true); }, [remaining]);

  const pointValue = Number(settings?.loyalty_point_value_cents) || 1;
  const pointsUsed = payments.filter((p) => p.method === 'points').reduce((s, p) => s + p.amount_cents, 0);
  const pointsAvailable = customer && settings?.loyalty_enabled === 'true' ? customer.loyalty_points * pointValue - pointsUsed : 0;

  const quick = useMemo(() => {
    const r = remaining;
    const set = new Set([r]);
    for (const step of [100, 500, 1000, 2000, 5000, 10000]) set.add(Math.ceil(r / step) * step);
    return [...set].filter((v) => v >= r && v > 0).sort((a, b) => a - b).slice(0, 5);
  }, [remaining]);

  function add(method, cents = toCents(amount)) {
    setError('');
    if (cents <= 0) return;
    let value = cents;
    if (method !== 'cash') value = Math.min(value, remaining);
    if (method === 'points') value = Math.min(value, pointsAvailable);
    if (value <= 0) return;
    setPayments((ps) => [...ps, { method, amount_cents: value }]);
  }

  function key(d) {
    if (d === 'del') return setAmount((a) => (fresh ? '0.00' : a.slice(0, -1) || '0'));
    if (fresh) { setFresh(false); setAmount(d === '.' ? '0.' : d); return; }
    setAmount((a) => (d === '.' && a.includes('.') ? a : a === '0' ? d : a + d));
  }

  async function finish() {
    setBusy(true);
    setError('');
    try {
      await onComplete(payments);
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Enter' && remaining === 0 && !busy) { e.preventDefault(); finish(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <Modal open onClose={busy ? undefined : onClose} title="Take payment" subtitle="Combine any methods to split the bill" width={820} className="pay-modal">
      <div className="pay-grid">
        <div className="pay-left">
          <div className="pay-due">
            <span>{remaining > 0 ? 'Amount due' : change > 0 ? 'Change due' : 'Paid in full'}</span>
            <strong className={remaining === 0 ? 'ok' : ''}>{money(remaining > 0 ? remaining : change)}</strong>
            <em className="muted">Total {money(total)}</em>
          </div>
          <div className="pay-entry">
            <span className="muted small">Tender amount</span>
            <div className="pay-amount">{money(toCents(amount))}</div>
          </div>
          <div className="quick-cash">
            {quick.map((q) => <button key={q} onClick={() => { setAmount(fromCents(q)); setFresh(true); }}>{money(q)}</button>)}
          </div>
          <div className="keypad">
            {['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'del'].map((d) => (
              <button key={d} onClick={() => key(d)}>{d === 'del' ? <Delete size={20} /> : d}</button>
            ))}
          </div>
        </div>
        <div className="pay-right">
          <div className="method-grid">
            {['cash', 'card', 'mobile', 'points'].map((m) => {
              const Icon = METHOD_ICONS[m];
              const disabled = remaining <= 0 || (m === 'points' && pointsAvailable <= 0);
              return (
                <button key={m} className={`method method-${m}`} disabled={disabled} onClick={() => add(m)}>
                  <Icon size={24} />
                  <strong>{METHOD_LABELS[m]}</strong>
                  <span>{m === 'points' ? (customer ? `${money(Math.max(0, pointsAvailable))} available` : 'Needs a customer') : `Add ${money(toCents(amount))}`}</span>
                </button>
              );
            })}
          </div>
          <div className="pay-list">
            <span className="muted small">Payments</span>
            {payments.length === 0 && <p className="muted small">Pick a method to add a payment. Tap a quick amount for cash.</p>}
            {payments.map((p, i) => {
              const Icon = METHOD_ICONS[p.method];
              return (
                <div key={i} className="pay-row">
                  <Icon size={18} />
                  <span>{METHOD_LABELS[p.method]}</span>
                  <strong>{money(p.amount_cents)}</strong>
                  <button className="icon-btn" onClick={() => setPayments((ps) => ps.filter((_, j) => j !== i))} aria-label="Remove"><X size={15} /></button>
                </div>
              );
            })}
          </div>
          {error && <div className="form-error">{error}</div>}
          <Button size="lg" icon={CheckCircle2} className="w100 complete-btn" disabled={remaining > 0} loading={busy} onClick={finish}>
            Complete sale {change > 0 && <span className="change-pill">Change {money(change)}</span>}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/* ------------------------------ Customer ------------------------------ */

function CustomerPicker({ onClose, onPick }) {
  const { toast } = useApp();
  const [q, setQ] = useState('');
  const [list, setList] = useState(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', email: '' });

  useEffect(() => {
    const t = setTimeout(async () => setList(await get(`/customers?sort=recent&limit=30&q=${encodeURIComponent(q)}`)), 180);
    return () => clearTimeout(t);
  }, [q]);

  async function create() {
    try {
      const c = await post('/customers', form);
      toast(`${c.name} added`);
      onPick(c);
    } catch (e) { toast(e.message, 'error'); }
  }

  return (
    <Modal open onClose={onClose} title={creating ? 'New customer' : 'Attach a customer'} width={520}
      footer={creating ? (
        <>
          <Button variant="ghost" onClick={() => setCreating(false)}>Back</Button>
          <Button onClick={create} disabled={!form.name}>Save and attach</Button>
        </>
      ) : null}>
      {creating ? (
        <div className="form-grid">
          <Field label="Full name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
          <Field label="Phone"><input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Email" className="span2"><input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
        </div>
      ) : (
        <>
          <div className="row gap">
            <SearchInput value={q} onChange={setQ} placeholder="Name, phone or email" autoFocus className="grow" />
            <Button variant="secondary" icon={UserPlus} onClick={() => { setCreating(true); setForm({ name: q, phone: '', email: '' }); }}>New</Button>
          </div>
          <div className="pick-list">
            {!list ? <Spinner /> : list.length === 0 ? <Empty icon={UserRound} title="No customers found" /> : list.map((c) => (
              <button key={c.id} className="pick-row" onClick={() => onPick(c)}>
                <Avatar name={c.name} size={34} />
                <span className="grow">
                  <strong>{c.name}</strong>
                  <span className="muted small block">{c.phone}</span>
                </span>
                <span className="r">
                  <strong>{num(c.loyalty_points)} pts</strong>
                  <span className="muted small block">{c.visits} visits</span>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}

/* ---------------------------- Line editing ---------------------------- */

function LineEditor({ line, onClose, onSave, onRemove }) {
  const [qty, setQty] = useState(String(line.qty));
  const [type, setType] = useState(line.discount?.type || 'percent');
  const [value, setValue] = useState(line.discount ? String(line.discount.type === 'amount' ? line.discount.value / 100 : line.discount.value) : '');
  const save = () => {
    const v = Number(value) || 0;
    onSave(Math.max(0.001, Number(qty) || 1), v > 0 ? { type, value: type === 'amount' ? Math.round(v * 100) : v } : null);
  };
  return (
    <Modal open onClose={onClose} title={line.product.name} subtitle={`${money(line.product.price_cents)} per ${line.product.unit}`} width={440}
      footer={(
        <>
          <Button variant="danger-ghost" icon={Trash2} onClick={onRemove}>Remove</Button>
          <span className="grow" />
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save}>Apply</Button>
        </>
      )}>
      <div className="form-grid">
        <Field label={`Quantity (${line.product.unit})`} className="span2"><input type="number" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus /></Field>
        <Field label="Item discount" className="span2">
          <div className="row gap">
            <Segmented value={type} onChange={setType} options={[{ value: 'percent', label: 'Percent' }, { value: 'amount', label: 'Amount' }]} />
            <input type="number" min="0" step="any" value={value} onChange={(e) => setValue(e.target.value)} placeholder={type === 'percent' ? '10' : '1.00'} className="grow" />
          </div>
        </Field>
        <div className="quick-row span2">
          {[5, 10, 15, 20, 50].map((p) => <button key={p} className="chip-btn" onClick={() => { setType('percent'); setValue(String(p)); }}>{p}%</button>)}
        </div>
      </div>
    </Modal>
  );
}

function DiscountModal({ value, subtotal, onClose, onSave }) {
  const [type, setType] = useState(value?.type || 'percent');
  const [v, setV] = useState(value ? String(value.type === 'amount' ? value.value / 100 : value.value) : '');
  const n = Number(v) || 0;
  const preview = type === 'percent' ? Math.round((subtotal * Math.min(n, 100)) / 100) : Math.min(Math.round(n * 100), subtotal);
  return (
    <Modal open onClose={onClose} title="Order discount" subtitle="Applied across the whole cart before tax" width={440}
      footer={(
        <>
          {value && <Button variant="danger-ghost" onClick={() => onSave(null)}>Remove discount</Button>}
          <span className="grow" />
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => onSave(n > 0 ? { type, value: type === 'amount' ? Math.round(n * 100) : n } : null)}>Apply</Button>
        </>
      )}>
      <div className="stack">
        <Segmented value={type} onChange={setType} options={[{ value: 'percent', label: 'Percent' }, { value: 'amount', label: 'Fixed amount' }]} />
        <input className="input-xl" type="number" min="0" step="any" value={v} onChange={(e) => setV(e.target.value)} autoFocus placeholder="0" />
        <div className="quick-row">
          {[5, 10, 15, 20, 25].map((p) => <button key={p} className="chip-btn" onClick={() => { setType('percent'); setV(String(p)); }}>{p}%</button>)}
        </div>
        <p className="muted">Customer saves <strong>{money(preview)}</strong></p>
      </div>
    </Modal>
  );
}

function NoteModal({ value, onClose, onSave }) {
  const [v, setV] = useState(value || '');
  return (
    <Modal open onClose={onClose} title="Order note" width={440} footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => onSave(v)}>Save note</Button></>}>
      <textarea rows={4} value={v} onChange={(e) => setV(e.target.value)} placeholder="Gift wrap, delivery details, special requests" autoFocus />
    </Modal>
  );
}

function HoldModal({ onClose, onHold, defaultLabel }) {
  const [label, setLabel] = useState(defaultLabel);
  const [busy, setBusy] = useState(false);
  return (
    <Modal open onClose={onClose} title="Park this order" subtitle="Serve the next customer and come back to it later" width={440}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button icon={PauseCircle} loading={busy} onClick={async () => { setBusy(true); await onHold(label); }}>Hold order</Button></>}>
      <Field label="Label (optional)"><input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Table 5, Sarah, Phone order" autoFocus /></Field>
    </Modal>
  );
}

function RecallModal({ held, products, onClose, onRecall, onDelete }) {
  const byId = new Map(products.map((p) => [p.id, p]));
  return (
    <Modal open onClose={onClose} title="Parked orders" subtitle={`${held.length} waiting`} width={560}>
      {held.length === 0 ? <Empty icon={PauseCircle} title="No parked orders">Use Hold to park a sale and serve the next customer.</Empty> : (
        <div className="pick-list">
          {held.map((h) => {
            const total = computeCart(h.payload.items.map((i) => {
              const p = byId.get(i.product_id) || { price_cents: 0, tax_rate: 0 };
              return { price_cents: p.price_cents, tax_rate: p.tax_rate, qty: i.qty, discount: i.discount };
            }), { orderDiscount: h.payload.order_discount }).total_cents;
            return (
              <div key={h.id} className="pick-row">
                <span className="held-icon"><PauseCircle size={20} /></span>
                <span className="grow">
                  <strong>{h.label}</strong>
                  <span className="muted small block">{h.payload.items.length} lines · {h.user_name} · {relative(h.created_at)}</span>
                </span>
                <strong>{money(total)}</strong>
                <Button size="sm" onClick={() => onRecall(h)}>Resume</Button>
                <button className="icon-btn" onClick={() => onDelete(h.id)} aria-label="Delete"><Trash2 size={16} /></button>
              </div>
            );
          })}
        </div>
      )}
    </Modal>
  );
}

function ReceiptModal({ sale, onClose }) {
  return (
    <Modal open onClose={onClose} width={760} className="receipt-modal">
      <div className="sale-done">
        <div className="sale-done-info">
          <div className="done-check"><CheckCircle2 size={44} /></div>
          <h2>Sale complete</h2>
          <p className="muted">Receipt #{sale.number}</p>
          {sale.change_cents > 0 ? (
            <div className="change-box"><span>Give change</span><strong>{money(sale.change_cents)}</strong></div>
          ) : (
            <div className="change-box ok"><span>Total paid</span><strong>{money(sale.total_cents)}</strong></div>
          )}
          {sale.points_earned > 0 && <p className="points-earned"><Gift size={16} /> {sale.customer_name} earned {sale.points_earned} points</p>}
          <div className="stack">
            <Button size="lg" icon={ShoppingCart} onClick={onClose} autoFocus>New sale</Button>
            <Button variant="secondary" icon={Printer} onClick={printReceipt}>Print receipt</Button>
          </div>
        </div>
        <div className="receipt-wrap"><Receipt sale={sale} /></div>
      </div>
    </Modal>
  );
}
