import { useMemo, useState } from 'react';
import { Boxes, Wallet, AlertTriangle, PackageX, SlidersHorizontal, History, ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { get, post } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { money, num, dateTime } from '../lib/format.js';
import { PageHeader, SearchInput, Spinner, Empty, Button, Modal, Field, StockBadge, Stat, Tabs, Segmented, CategoryIcon, Badge } from '../components/ui.jsx';

const REASONS = { initial: 'Opening stock', sale: 'Sale', refund: 'Refund', purchase: 'Purchase', adjustment: 'Adjustment', damage: 'Damaged or lost', count: 'Stock count' };

export default function Inventory() {
  const { toast } = useApp();
  const [tab, setTab] = useState('stock');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [adjusting, setAdjusting] = useState(null);
  const summary = useLoad(() => get('/inventory/summary'), []);
  const products = useLoad(() => get('/products'), []);
  const moves = useLoad(() => (tab === 'moves' ? get('/inventory/movements?limit=300') : Promise.resolve(null)), [tab]);

  const rows = useMemo(() => (products.data || []).filter((p) => {
    if (filter === 'low' && !(p.track_stock && p.stock <= p.low_stock && p.stock > 0)) return false;
    if (filter === 'out' && !(p.track_stock && p.stock <= 0)) return false;
    const s = q.toLowerCase();
    return !s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s);
  }).sort((a, b) => (filter === 'all' ? 0 : a.stock - b.stock)), [products.data, q, filter]);

  const s = summary.data;
  return (
    <div className="page">
      <PageHeader title="Inventory" subtitle="Stock levels, valuation and every movement" />
      {s && (
        <div className="grid-4">
          <Stat label="Stock value at cost" value={money(s.stock_value_cents)} icon={Wallet} />
          <Stat label="Retail value" value={money(s.retail_value_cents)} icon={Boxes} tone="cyan" hint={`${money(s.retail_value_cents - s.stock_value_cents)} potential profit`} />
          <Stat label="Low stock" value={num(s.low_stock)} icon={AlertTriangle} tone="amber" hint="items at or below alert level" />
          <Stat label="Out of stock" value={num(s.out_of_stock)} icon={PackageX} tone="red" hint="items you cannot sell" />
        </div>
      )}
      <div className="card">
        <Tabs value={tab} onChange={setTab} tabs={[{ value: 'stock', label: 'Stock levels', icon: Boxes }, { value: 'moves', label: 'Movement history', icon: History }]} />
        {tab === 'stock' ? (
          <>
            <div className="filters">
              <SearchInput value={q} onChange={setQ} placeholder="Search products" className="grow" />
              <Segmented value={filter} onChange={setFilter} options={[{ value: 'all', label: 'All' }, { value: 'low', label: 'Low' }, { value: 'out', label: 'Out' }]} />
            </div>
            {products.loading && !products.data ? <Spinner /> : rows.length === 0 ? <Empty title="Nothing here" /> : (
              <table className="table">
                <thead><tr><th>Product</th><th>Category</th><th className="r">On hand</th><th className="r">Alert at</th><th className="r">Value at cost</th><th>Status</th><th /></tr></thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <div className="prod-cell">
                          <span className="prod-thumb" style={{ '--c': p.category_color }}><CategoryIcon name={p.category_icon} size={18} /></span>
                          <span><strong>{p.name}</strong><span className="muted small block">{p.sku}</span></span>
                        </div>
                      </td>
                      <td>{p.category_name}</td>
                      <td className="r"><strong>{p.track_stock ? `${num(p.stock, 2)} ${p.unit}` : 'Not tracked'}</strong></td>
                      <td className="r muted">{num(p.low_stock)}</td>
                      <td className="r">{p.track_stock ? money(Math.max(0, p.stock) * p.cost_cents) : ''}</td>
                      <td><StockBadge product={p} /></td>
                      <td className="r"><Button size="sm" variant="secondary" icon={SlidersHorizontal} onClick={() => setAdjusting(p)}>Adjust</Button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </>
        ) : moves.loading || !moves.data ? <Spinner /> : (
          <table className="table">
            <thead><tr><th>When</th><th>Product</th><th>Reason</th><th>Reference</th><th className="r">Change</th><th className="r">Balance</th><th>By</th></tr></thead>
            <tbody>
              {moves.data.map((m) => (
                <tr key={m.id}>
                  <td>{dateTime(m.created_at)}</td>
                  <td><strong>{m.product_name}</strong><span className="muted small block">{m.sku}</span></td>
                  <td><Badge tone={m.change > 0 ? 'success' : m.reason === 'sale' ? 'info' : 'warning'}>{REASONS[m.reason]}</Badge>{m.note && <span className="muted small block">{m.note}</span>}</td>
                  <td className="mono muted">{m.reference}</td>
                  <td className={`r ${m.change > 0 ? 'ok-text' : 'danger-text'}`}>
                    {m.change > 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />} {num(Math.abs(m.change), 2)}
                  </td>
                  <td className="r">{num(m.stock_after, 2)}</td>
                  <td>{m.user_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {adjusting && (
        <AdjustModal product={adjusting} onClose={() => setAdjusting(null)}
          onDone={() => { setAdjusting(null); products.reload(); summary.reload(); moves.reload(); toast('Stock updated'); }} />
      )}
    </div>
  );
}

function AdjustModal({ product, onClose, onDone }) {
  const { toast } = useApp();
  const [mode, setMode] = useState('add');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState('purchase');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const n = Number(qty) || 0;
  const after = mode === 'set' ? n : mode === 'add' ? product.stock + n : product.stock - n;

  async function save() {
    setBusy(true);
    try {
      await post('/inventory/adjust', {
        product_id: product.id,
        mode: mode === 'set' ? 'set' : 'change',
        quantity: mode === 'remove' ? -n : n,
        reason: mode === 'set' ? 'count' : reason,
        note,
      });
      onDone();
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Adjust ${product.name}`} subtitle={`Currently ${num(product.stock, 2)} ${product.unit} on hand`} width={480}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} loading={busy} disabled={!qty}>Save adjustment</Button></>}>
      <div className="stack">
        <Segmented value={mode} onChange={(m) => { setMode(m); setReason(m === 'add' ? 'purchase' : 'damage'); }}
          options={[{ value: 'add', label: 'Add stock' }, { value: 'remove', label: 'Remove stock' }, { value: 'set', label: 'Stock count' }]} />
        <Field label={mode === 'set' ? 'Counted quantity' : 'Quantity'}><input className="input-xl" type="number" step="any" min="0" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus /></Field>
        {mode !== 'set' && (
          <Field label="Reason">
            <select value={reason} onChange={(e) => setReason(e.target.value)}>
              {mode === 'add' ? <><option value="purchase">Delivery received</option><option value="adjustment">Correction</option></> : <><option value="damage">Damaged or lost</option><option value="adjustment">Correction</option></>}
            </select>
          </Field>
        )}
        <Field label="Note"><input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" /></Field>
        <div className="after-box">New balance <strong>{num(after, 2)} {product.unit}</strong></div>
      </div>
    </Modal>
  );
}
