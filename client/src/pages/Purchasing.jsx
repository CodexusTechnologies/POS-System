import { useState } from 'react';
import { Plus, Truck, ClipboardList, PackageCheck, XCircle, Trash2, Building2 } from 'lucide-react';
import { get, post, put, del } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { money, num, date, toCents, fromCents, dateTime } from '../lib/format.js';
import { PageHeader, Spinner, Empty, Button, Modal, Field, Tabs, StatusBadge, IconButton } from '../components/ui.jsx';

export default function Purchasing() {
  const { toast } = useApp();
  const [tab, setTab] = useState('orders');
  const [creating, setCreating] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [supplier, setSupplier] = useState(null);
  const orders = useLoad(() => get('/purchase-orders'), []);
  const suppliers = useLoad(() => get('/suppliers'), []);

  return (
    <div className="page">
      <PageHeader title="Purchasing" subtitle="Suppliers and purchase orders that restock your shelves automatically">
        {tab === 'orders'
          ? <Button icon={Plus} onClick={() => setCreating(true)}>New purchase order</Button>
          : <Button icon={Plus} onClick={() => setSupplier({})}>New supplier</Button>}
      </PageHeader>
      <div className="card">
        <Tabs value={tab} onChange={setTab} tabs={[
          { value: 'orders', label: 'Purchase orders', icon: ClipboardList, count: orders.data?.filter((o) => o.status === 'ordered').length },
          { value: 'suppliers', label: 'Suppliers', icon: Building2, count: suppliers.data?.length },
        ]} />
        {tab === 'orders' ? (
          orders.loading && !orders.data ? <Spinner /> : orders.data.length === 0 ? <Empty icon={Truck} title="No purchase orders yet" /> : (
            <table className="table hover">
              <thead><tr><th>Order</th><th>Supplier</th><th>Created</th><th className="r">Lines</th><th className="r">Total cost</th><th>Status</th></tr></thead>
              <tbody>
                {orders.data.map((o) => (
                  <tr key={o.id} onClick={() => setViewing(o.id)}>
                    <td><strong>{o.number}</strong></td>
                    <td>{o.supplier_name}</td>
                    <td>{date(o.created_at)}</td>
                    <td className="r">{o.line_count}</td>
                    <td className="r"><strong>{money(o.total_cost_cents)}</strong></td>
                    <td><StatusBadge status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )
        ) : suppliers.loading && !suppliers.data ? <Spinner /> : (
          <table className="table hover">
            <thead><tr><th>Supplier</th><th>Contact</th><th>Phone</th><th>Email</th><th className="r">Orders</th><th className="r">Purchased</th></tr></thead>
            <tbody>
              {suppliers.data.map((s) => (
                <tr key={s.id} onClick={() => setSupplier(s)}>
                  <td><strong>{s.name}</strong><span className="muted small block">{s.address}</span></td>
                  <td>{s.contact_name}</td>
                  <td>{s.phone}</td>
                  <td>{s.email}</td>
                  <td className="r">{s.order_count}</td>
                  <td className="r"><strong>{money(s.purchased_cents)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {creating && <PoModal suppliers={suppliers.data || []} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); orders.reload(); toast('Purchase order created'); }} />}
      {viewing && <PoView id={viewing} onClose={() => setViewing(null)} onChanged={() => { orders.reload(); suppliers.reload(); }} />}
      {supplier && <SupplierModal supplier={supplier} onClose={() => setSupplier(null)} onSaved={() => { setSupplier(null); suppliers.reload(); toast('Supplier saved'); }} />}
    </div>
  );
}

function PoModal({ suppliers, onClose, onSaved }) {
  const { toast } = useApp();
  const products = useLoad(() => get('/products'), []);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id || '');
  const [lines, setLines] = useState([{ product_id: '', qty: 12, cost: '' }]);
  const [notes, setNotes] = useState('');
  const byId = new Map((products.data || []).map((p) => [p.id, p]));
  const total = lines.reduce((s, l) => s + (Number(l.qty) || 0) * toCents(l.cost), 0);
  const lowStock = (products.data || []).filter((p) => p.track_stock && p.stock <= p.low_stock);

  async function save() {
    try {
      await post('/purchase-orders', { supplier_id: supplierId, notes, items: lines.filter((l) => l.product_id).map((l) => ({ product_id: Number(l.product_id), qty: Number(l.qty), cost_cents: toCents(l.cost) })) });
      onSaved();
    } catch (e) { toast(e.message, 'error'); }
  }

  return (
    <Modal open onClose={onClose} title="New purchase order" subtitle="Receive it later to add stock automatically" width={760}
      footer={<><span className="muted">Total cost <strong>{money(total)}</strong></span><span className="grow" /><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={!lines.some((l) => l.product_id)}>Create order</Button></>}>
      {!products.data ? <Spinner /> : (
        <div className="stack">
          <div className="form-grid">
            <Field label="Supplier">
              <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
                {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <Field label="Notes"><input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Delivery instructions" /></Field>
          </div>
          {lowStock.length > 0 && (
            <button className="suggest" onClick={() => setLines(lowStock.map((p) => ({ product_id: p.id, qty: Math.max(12, p.low_stock * 3), cost: fromCents(p.cost_cents) })))}>
              <PackageCheck size={18} /> Fill with {lowStock.length} low stock items
            </button>
          )}
          <table className="table compact">
            <thead><tr><th>Product</th><th className="r">Qty</th><th className="r">Unit cost</th><th className="r">Line total</th><th /></tr></thead>
            <tbody>
              {lines.map((l, i) => (
                <tr key={i}>
                  <td>
                    <select value={l.product_id} onChange={(e) => {
                      const p = byId.get(Number(e.target.value));
                      setLines(lines.map((x, j) => (j === i ? { ...x, product_id: e.target.value, cost: p ? fromCents(p.cost_cents) : x.cost } : x)));
                    }}>
                      <option value="">Choose a product</option>
                      {products.data.map((p) => <option key={p.id} value={p.id}>{p.name} ({num(p.stock, 1)} on hand)</option>)}
                    </select>
                  </td>
                  <td className="r"><input className="qty-input" type="number" min="0" value={l.qty} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, qty: e.target.value } : x)))} /></td>
                  <td className="r"><input className="qty-input" type="number" min="0" step="0.01" value={l.cost} onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, cost: e.target.value } : x)))} /></td>
                  <td className="r">{money((Number(l.qty) || 0) * toCents(l.cost))}</td>
                  <td className="r"><IconButton icon={Trash2} label="Remove" onClick={() => setLines(lines.filter((_, j) => j !== i))} /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <Button variant="ghost" icon={Plus} onClick={() => setLines([...lines, { product_id: '', qty: 12, cost: '' }])}>Add line</Button>
        </div>
      )}
    </Modal>
  );
}

function PoView({ id, onClose, onChanged }) {
  const { toast } = useApp();
  const po = useLoad(() => get(`/purchase-orders/${id}`), [id]);
  const act = async (path, msg) => {
    try { await post(`/purchase-orders/${id}/${path}`); po.reload(); onChanged(); toast(msg); } catch (e) { toast(e.message, 'error'); }
  };
  const d = po.data;
  return (
    <Modal open onClose={onClose} title={d ? `Purchase order ${d.number}` : 'Purchase order'} subtitle={d ? `${d.supplier_name}, created ${dateTime(d.created_at)} by ${d.created_by_name}` : ''} width={680}
      footer={d && d.status === 'ordered' ? (
        <>
          <Button variant="danger-ghost" icon={XCircle} onClick={() => act('cancel', 'Order cancelled')}>Cancel order</Button>
          <span className="grow" />
          <Button icon={PackageCheck} onClick={() => act('receive', 'Stock received and updated')}>Receive all items</Button>
        </>
      ) : null}>
      {!d ? <Spinner /> : (
        <>
          <div className="row gap mb"><StatusBadge status={d.status} />{d.received_at && <span className="muted small">Received {dateTime(d.received_at)}</span>}</div>
          <table className="table compact">
            <thead><tr><th>Product</th><th className="r">Qty</th><th className="r">Unit cost</th><th className="r">Total</th></tr></thead>
            <tbody>
              {d.items.map((i) => (
                <tr key={i.id}><td>{i.product_name}<span className="muted small block">{i.sku}</span></td><td className="r">{num(i.qty)} {i.unit}</td><td className="r">{money(i.cost_cents)}</td><td className="r">{money(i.qty * i.cost_cents)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={3}><strong>Total</strong></td><td className="r"><strong>{money(d.total_cost_cents)}</strong></td></tr></tfoot>
          </table>
          {d.notes && <p className="muted mt">{d.notes}</p>}
        </>
      )}
    </Modal>
  );
}

function SupplierModal({ supplier, onClose, onSaved }) {
  const { toast } = useApp();
  const isNew = !supplier.id;
  const [f, setF] = useState({ name: supplier.name || '', contact_name: supplier.contact_name || '', phone: supplier.phone || '', email: supplier.email || '', address: supplier.address || '' });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    try {
      if (isNew) await post('/suppliers', f); else await put(`/suppliers/${supplier.id}`, f);
      onSaved();
    } catch (e) { toast(e.message, 'error'); }
  }
  return (
    <Modal open onClose={onClose} title={isNew ? 'New supplier' : supplier.name} width={560}
      footer={(
        <>
          {!isNew && <Button variant="danger-ghost" icon={Trash2} onClick={async () => { try { await del(`/suppliers/${supplier.id}`); onSaved(); } catch (e) { toast(e.message, 'error'); } }}>Delete</Button>}
          <span className="grow" />
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={!f.name}>Save</Button>
        </>
      )}>
      <div className="form-grid">
        <Field label="Company name" className="span2"><input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label="Contact person"><input value={f.contact_name} onChange={set('contact_name')} /></Field>
        <Field label="Phone"><input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><input value={f.email} onChange={set('email')} /></Field>
        <Field label="Address"><input value={f.address} onChange={set('address')} /></Field>
      </div>
    </Modal>
  );
}
