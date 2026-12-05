import { useMemo, useState } from 'react';
import { Plus, Tags, Package, Star, Archive, Pencil, Trash2 } from 'lucide-react';
import { get, post, put, del } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { money, toCents, fromCents, num, pct } from '../lib/format.js';
import { PageHeader, SearchInput, Spinner, Empty, Button, Modal, Field, StockBadge, CategoryIcon, CATEGORY_ICONS, Toggle, Badge, IconButton } from '../components/ui.jsx';

export default function Products() {
  const { can, toast } = useApp();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [showArchived, setShowArchived] = useState(false);
  const [editing, setEditing] = useState(null);
  const [catsOpen, setCatsOpen] = useState(false);
  const products = useLoad(() => get(`/products?active=${showArchived ? 'all' : ''}`), [showArchived]);
  const categories = useLoad(() => get('/categories'), []);
  const manage = can('products.manage');

  const rows = useMemo(() => (products.data || []).filter((p) => {
    if (cat && p.category_id !== Number(cat)) return false;
    const s = q.toLowerCase();
    return !s || p.name.toLowerCase().includes(s) || p.sku.toLowerCase().includes(s) || (p.barcode || '').includes(s);
  }), [products.data, q, cat]);

  return (
    <div className="page">
      <PageHeader title="Products" subtitle={`${num(products.data?.length || 0)} products in your catalog`}>
        {manage && <Button variant="secondary" icon={Tags} onClick={() => setCatsOpen(true)}>Categories</Button>}
        {manage && <Button icon={Plus} onClick={() => setEditing({})}>New product</Button>}
      </PageHeader>
      <div className="card">
        <div className="filters">
          <SearchInput value={q} onChange={setQ} placeholder="Name, SKU or barcode" className="grow" />
          <select value={cat} onChange={(e) => setCat(e.target.value)}>
            <option value="">All categories</option>
            {(categories.data || []).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label className="check"><input type="checkbox" checked={showArchived} onChange={(e) => setShowArchived(e.target.checked)} /> Show archived</label>
        </div>
        {products.loading && !products.data ? <Spinner /> : rows.length === 0 ? <Empty title="No products found" /> : (
          <table className="table hover">
            <thead>
              <tr><th>Product</th><th>Category</th><th>Barcode</th><th className="r">Price</th><th className="r">Cost</th><th className="r">Margin</th><th>Tax</th><th>Stock</th></tr>
            </thead>
            <tbody>
              {rows.map((p) => {
                const net = p.price_cents;
                const margin = net ? (net - p.cost_cents) / net : 0;
                return (
                  <tr key={p.id} onClick={() => manage && setEditing(p)} className={p.active ? '' : 'dim'}>
                    <td>
                      <div className="prod-cell">
                        <span className="prod-thumb" style={{ '--c': p.category_color || '#020181' }}><CategoryIcon name={p.category_icon} size={18} /></span>
                        <span>
                          <strong>{p.name} {p.favorite ? <Star size={13} className="star" /> : null}</strong>
                          <span className="muted small block">{p.sku}{!p.active && ' · archived'}</span>
                        </span>
                      </div>
                    </td>
                    <td>{p.category_name || <span className="muted">None</span>}</td>
                    <td className="mono muted">{p.barcode}</td>
                    <td className="r"><strong>{money(p.price_cents)}</strong></td>
                    <td className="r muted">{money(p.cost_cents)}</td>
                    <td className="r"><span className={margin < 0.25 ? 'warn-text' : 'ok-text'}>{pct(margin, 0)}</span></td>
                    <td>{p.tax_rate}%</td>
                    <td><StockBadge product={p} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {editing && (
        <ProductModal product={editing} categories={categories.data || []} onClose={() => setEditing(null)}
          onSaved={(msg) => { setEditing(null); products.reload(); toast(msg); }} />
      )}
      {catsOpen && <CategoriesModal categories={categories.data || []} onClose={() => setCatsOpen(false)} onChanged={() => { categories.reload(); products.reload(); }} />}
    </div>
  );
}

function ProductModal({ product, categories, onClose, onSaved }) {
  const { toast, settings } = useApp();
  const isNew = !product.id;
  const [f, setF] = useState({
    name: product.name || '',
    sku: product.sku || '',
    barcode: product.barcode || '',
    category_id: product.category_id || categories[0]?.id || '',
    price: product.price_cents !== undefined ? fromCents(product.price_cents) : '',
    cost: product.cost_cents !== undefined ? fromCents(product.cost_cents) : '',
    tax_rate: product.tax_rate ?? settings?.default_tax_rate ?? 0,
    unit: product.unit || 'pcs',
    low_stock: product.low_stock ?? 5,
    stock: 0,
    track_stock: product.track_stock ?? 1,
    favorite: !!product.favorite,
    active: product.active ?? 1,
    description: product.description || '',
  });
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const margin = toCents(f.price) ? (toCents(f.price) - toCents(f.cost)) / toCents(f.price) : 0;

  async function save() {
    setBusy(true);
    const body = { ...f, price_cents: toCents(f.price), cost_cents: toCents(f.cost), tax_rate: Number(f.tax_rate), low_stock: Number(f.low_stock), stock: Number(f.stock) };
    try {
      if (isNew) await post('/products', body);
      else await put(`/products/${product.id}`, body);
      onSaved(isNew ? `${f.name} created` : `${f.name} saved`);
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  }

  async function archive() {
    await del(`/products/${product.id}`);
    onSaved(`${product.name} archived`);
  }

  return (
    <Modal open onClose={onClose} title={isNew ? 'New product' : 'Edit product'} subtitle={isNew ? 'Add an item to your catalog' : product.sku} width={680}
      footer={(
        <>
          {!isNew && product.active ? <Button variant="danger-ghost" icon={Archive} onClick={archive}>Archive</Button> : null}
          <span className="grow" />
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={save} loading={busy} disabled={!f.name || !f.price}>{isNew ? 'Create product' : 'Save changes'}</Button>
        </>
      )}>
      <div className="form-grid cols-3">
        <Field label="Product name" className="span2"><input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label="Category">
          <select value={f.category_id} onChange={set('category_id')}>
            <option value="">None</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="SKU" hint={isNew ? 'Leave blank to generate' : undefined}><input value={f.sku} onChange={set('sku')} /></Field>
        <Field label="Barcode"><input value={f.barcode} onChange={set('barcode')} placeholder="Scan or type" /></Field>
        <Field label="Unit">
          <select value={f.unit} onChange={set('unit')}>
            {['pcs', 'kg', 'g', 'l', 'ml', 'pack', 'box', 'hour'].map((u) => <option key={u}>{u}</option>)}
          </select>
        </Field>
        <Field label="Selling price"><input type="number" step="0.01" min="0" value={f.price} onChange={set('price')} /></Field>
        <Field label="Cost price" hint={f.price ? `Margin ${pct(margin, 0)}` : undefined}><input type="number" step="0.01" min="0" value={f.cost} onChange={set('cost')} /></Field>
        <Field label="Tax rate (%)"><input type="number" step="0.01" min="0" value={f.tax_rate} onChange={set('tax_rate')} /></Field>
        {isNew && <Field label="Opening stock"><input type="number" step="any" value={f.stock} onChange={set('stock')} /></Field>}
        <Field label="Low stock alert at"><input type="number" step="any" value={f.low_stock} onChange={set('low_stock')} /></Field>
        <Field label="Description" className={isNew ? 'span1' : 'span2'}><input value={f.description} onChange={set('description')} /></Field>
      </div>
      <div className="toggles">
        <Toggle checked={!!f.track_stock} onChange={(v) => setF({ ...f, track_stock: v ? 1 : 0 })} label="Track inventory" description="Count stock and warn when running low" />
        <Toggle checked={f.favorite} onChange={(v) => setF({ ...f, favorite: v })} label="Favorite" description="Show in the Favorites tab on the register" />
        {!isNew && <Toggle checked={!!f.active} onChange={(v) => setF({ ...f, active: v ? 1 : 0 })} label="Available for sale" />}
      </div>
    </Modal>
  );
}

const PALETTE = ['#B45309', '#0891B2', '#D97706', '#DB2777', '#16A34A', '#65A30D', '#7C3AED', '#E11D48', '#2563EB', '#020181', '#0F766E', '#475569'];

function CategoriesModal({ categories, onClose, onChanged }) {
  const { toast } = useApp();
  const [form, setForm] = useState({ name: '', color: PALETTE[9], icon: 'package' });
  const [editId, setEditId] = useState(null);

  async function save() {
    try {
      if (editId) await put(`/categories/${editId}`, form);
      else await post('/categories', form);
      setForm({ name: '', color: PALETTE[9], icon: 'package' });
      setEditId(null);
      onChanged();
    } catch (e) { toast(e.message, 'error'); }
  }

  return (
    <Modal open onClose={onClose} title="Categories" subtitle="Organise the register and your reports" width={620}>
      <div className="cat-form">
        <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Category name" />
        <div className="swatches">
          {PALETTE.map((c) => <button key={c} className={form.color === c ? 'on' : ''} style={{ background: c }} onClick={() => setForm({ ...form, color: c })} aria-label={c} />)}
        </div>
        <div className="icon-pick">
          {Object.keys(CATEGORY_ICONS).map((i) => (
            <button key={i} className={form.icon === i ? 'on' : ''} onClick={() => setForm({ ...form, icon: i })} style={{ '--c': form.color }}><CategoryIcon name={i} size={17} /></button>
          ))}
        </div>
        <Button icon={editId ? Pencil : Plus} onClick={save} disabled={!form.name}>{editId ? 'Update' : 'Add category'}</Button>
      </div>
      <div className="pick-list">
        {categories.length === 0 && <Empty icon={Package} title="No categories yet" />}
        {categories.map((c) => (
          <div key={c.id} className="pick-row">
            <span className="prod-thumb" style={{ '--c': c.color }}><CategoryIcon name={c.icon} size={18} /></span>
            <strong className="grow">{c.name}</strong>
            <Badge>{c.product_count} products</Badge>
            <IconButton icon={Pencil} label="Edit" onClick={() => { setEditId(c.id); setForm({ name: c.name, color: c.color, icon: c.icon }); }} />
            <IconButton icon={Trash2} label="Delete" onClick={async () => { await del(`/categories/${c.id}`); onChanged(); }} />
          </div>
        ))}
      </div>
    </Modal>
  );
}
