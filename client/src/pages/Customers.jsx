import { useEffect, useState } from 'react';
import { UserPlus, Users, Gift, Wallet, CalendarDays, Pencil, Trash2, Phone, Mail } from 'lucide-react';
import { get, post, put, del } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { money, num, relative, date, dateTime } from '../lib/format.js';
import { PageHeader, SearchInput, Spinner, Empty, Button, Modal, Field, Drawer, Avatar, StatusBadge, Segmented, Badge } from '../components/ui.jsx';
import { SaleDrawer } from './Sales.jsx';

function tier(spent) {
  if (spent >= 100000) return ['Platinum', 'info'];
  if (spent >= 50000) return ['Gold', 'warning'];
  if (spent >= 20000) return ['Silver', 'neutral'];
  return ['Member', 'success'];
}

export default function Customers() {
  const { toast, can } = useApp();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('spent');
  const [debounced, setDebounced] = useState('');
  const [openId, setOpenId] = useState(null);
  const [editing, setEditing] = useState(null);
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 220); return () => clearTimeout(t); }, [q]);
  const list = useLoad(() => get(`/customers?sort=${sort}&q=${encodeURIComponent(debounced)}`), [debounced, sort]);

  return (
    <div className="page">
      <PageHeader title="Customers" subtitle="Know your regulars and reward their loyalty">
        <Button icon={UserPlus} onClick={() => setEditing({})}>New customer</Button>
      </PageHeader>
      <div className="card">
        <div className="filters">
          <SearchInput value={q} onChange={setQ} placeholder="Name, phone or email" className="grow" />
          <Segmented value={sort} onChange={setSort} options={[{ value: 'spent', label: 'Top spenders' }, { value: 'recent', label: 'Recent' }, { value: 'name', label: 'A to Z' }]} />
        </div>
        {list.loading && !list.data ? <Spinner /> : list.data.length === 0 ? <Empty icon={Users} title="No customers yet" /> : (
          <table className="table hover">
            <thead><tr><th>Customer</th><th>Contact</th><th>Tier</th><th className="r">Visits</th><th className="r">Lifetime spend</th><th className="r">Points</th><th>Last visit</th></tr></thead>
            <tbody>
              {list.data.map((c) => {
                const [t, tone] = tier(c.total_spent_cents);
                return (
                  <tr key={c.id} onClick={() => setOpenId(c.id)}>
                    <td><div className="prod-cell"><Avatar name={c.name} size={34} /><strong>{c.name}</strong></div></td>
                    <td><span className="block">{c.phone}</span><span className="muted small">{c.email}</span></td>
                    <td><Badge tone={tone}>{t}</Badge></td>
                    <td className="r">{num(c.visits)}</td>
                    <td className="r"><strong>{money(c.total_spent_cents)}</strong></td>
                    <td className="r">{num(c.loyalty_points)}</td>
                    <td>{relative(c.last_visit_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
      {openId && <CustomerDrawer id={openId} onClose={() => setOpenId(null)} onEdit={(c) => setEditing(c)} canDelete={can('customers.delete')}
        onDeleted={() => { setOpenId(null); list.reload(); toast('Customer removed'); }} />}
      {editing && (
        <CustomerModal customer={editing} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); list.reload(); if (openId) { const id = openId; setOpenId(null); setTimeout(() => setOpenId(id)); } toast('Customer saved'); }} />
      )}
    </div>
  );
}

function CustomerDrawer({ id, onClose, onEdit, onDeleted, canDelete }) {
  const [c, setC] = useState(null);
  const [sale, setSale] = useState(null);
  useEffect(() => { get(`/customers/${id}`).then(setC); }, [id]);
  return (
    <Drawer open onClose={onClose} title={c?.name || 'Customer'} subtitle={c ? `Customer since ${date(c.created_at)}` : ''} width={500}
      footer={c && (
        <>
          {canDelete && <Button variant="danger-ghost" icon={Trash2} onClick={async () => { await del(`/customers/${c.id}`); onDeleted(); }}>Delete</Button>}
          <span className="grow" />
          <Button variant="secondary" icon={Pencil} onClick={() => onEdit(c)}>Edit</Button>
        </>
      )}>
      {!c ? <Spinner /> : (
        <div className="stack">
          <div className="profile">
            <Avatar name={c.name} size={60} />
            <div>
              <h3>{c.name}</h3>
              {c.phone && <span className="muted small block"><Phone size={13} /> {c.phone}</span>}
              {c.email && <span className="muted small block"><Mail size={13} /> {c.email}</span>}
            </div>
          </div>
          <div className="mini-stats">
            <div><Wallet size={18} /><strong>{money(c.total_spent_cents)}</strong><span>Lifetime spend</span></div>
            <div><Gift size={18} /><strong>{num(c.loyalty_points)}</strong><span>Points</span></div>
            <div><CalendarDays size={18} /><strong>{num(c.visits)}</strong><span>Visits</span></div>
          </div>
          {c.favorites.length > 0 && (
            <div>
              <h4>Usually buys</h4>
              <div className="row gap wrap">{c.favorites.map((f) => <Badge key={f.name} tone="info">{f.name} x{num(f.qty)}</Badge>)}</div>
            </div>
          )}
          {c.notes && <div className="card subtle">{c.notes}</div>}
          <div>
            <h4>Purchase history</h4>
            {c.sales.length === 0 ? <p className="muted">No purchases yet.</p> : (
              <ul className="simple-list">
                {c.sales.map((s) => (
                  <li key={s.id} className="clickable" onClick={() => setSale(s.id)}>
                    <span><strong>#{s.number}</strong><span className="muted small block">{dateTime(s.created_at)} · {num(s.item_count, 2)} items</span></span>
                    <span className="r"><strong>{money(s.total_cents)}</strong>{s.status !== 'completed' && <span className="block"><StatusBadge status={s.status} /></span>}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {sale && <SaleDrawer id={sale} onClose={() => setSale(null)} />}
    </Drawer>
  );
}

function CustomerModal({ customer, onClose, onSaved }) {
  const { toast, can } = useApp();
  const isNew = !customer.id;
  const [f, setF] = useState({ name: customer.name || '', phone: customer.phone || '', email: customer.email || '', address: customer.address || '', notes: customer.notes || '', loyalty_points: customer.loyalty_points ?? 0 });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    try {
      if (isNew) await post('/customers', f);
      else await put(`/customers/${customer.id}`, f);
      onSaved();
    } catch (e) { toast(e.message, 'error'); }
  }
  return (
    <Modal open onClose={onClose} title={isNew ? 'New customer' : 'Edit customer'} width={560}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={!f.name}>Save</Button></>}>
      <div className="form-grid">
        <Field label="Full name" className="span2"><input value={f.name} onChange={set('name')} autoFocus /></Field>
        <Field label="Phone"><input value={f.phone} onChange={set('phone')} /></Field>
        <Field label="Email"><input value={f.email} onChange={set('email')} /></Field>
        <Field label="Address" className="span2"><input value={f.address} onChange={set('address')} /></Field>
        <Field label="Notes" className="span2"><textarea rows={3} value={f.notes} onChange={set('notes')} placeholder="Allergies, preferences, birthday" /></Field>
        {!isNew && can('customers.delete') && <Field label="Loyalty points" hint="Manual correction"><input type="number" value={f.loyalty_points} onChange={set('loyalty_points')} /></Field>}
      </div>
    </Modal>
  );
}
