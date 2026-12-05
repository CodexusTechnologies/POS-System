import { useState } from 'react';
import { UserPlus, ShieldCheck, Shield, User } from 'lucide-react';
import { get, post, put } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { relative, ROLE_LABELS } from '../lib/format.js';
import { PageHeader, Spinner, Button, Modal, Field, Avatar, Badge, Toggle } from '../components/ui.jsx';

const ROLE_INFO = {
  admin: { icon: ShieldCheck, tone: 'info', text: 'Everything, including team, settings, backups and the audit log' },
  manager: { icon: Shield, tone: 'warning', text: 'Run the store: products, stock, refunds, purchasing and reports' },
  cashier: { icon: User, tone: 'success', text: 'Sell, look up products and customers, manage their own shift' },
};

export default function Users() {
  const { toast } = useApp();
  const users = useLoad(() => get('/users'), []);
  const [editing, setEditing] = useState(null);
  return (
    <div className="page">
      <PageHeader title="Team" subtitle="Give every person their own login, PIN and the right level of access">
        <Button icon={UserPlus} onClick={() => setEditing({})}>Add team member</Button>
      </PageHeader>
      <div className="grid-3">
        {Object.entries(ROLE_INFO).map(([role, info]) => (
          <div key={role} className="card role-card">
            <span className={`stat-icon tone-${role === 'admin' ? 'brand' : role === 'manager' ? 'amber' : 'green'}`}><info.icon size={18} /></span>
            <div><strong>{ROLE_LABELS[role]}</strong><p className="muted small">{info.text}</p></div>
          </div>
        ))}
      </div>
      <div className="card">
        {users.loading && !users.data ? <Spinner /> : (
          <table className="table hover">
            <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>PIN</th><th className="r">Sales today</th><th>Last sign in</th><th>Status</th></tr></thead>
            <tbody>
              {users.data.map((u) => (
                <tr key={u.id} onClick={() => setEditing(u)} className={u.active ? '' : 'dim'}>
                  <td><div className="prod-cell"><Avatar name={u.full_name} size={34} /><span><strong>{u.full_name}</strong><span className="muted small block">{u.email}</span></span></div></td>
                  <td className="mono">{u.username}</td>
                  <td><Badge tone={ROLE_INFO[u.role].tone}>{ROLE_LABELS[u.role]}</Badge></td>
                  <td>{u.has_pin ? 'Set' : <span className="muted">None</span>}</td>
                  <td className="r">{u.sales_today}</td>
                  <td>{relative(u.last_login_at)}</td>
                  <td>{u.active ? <Badge tone="success" dot>Active</Badge> : <Badge dot>Disabled</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {editing && <UserModal user={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); users.reload(); toast('Team member saved'); }} />}
    </div>
  );
}

function UserModal({ user, onClose, onSaved }) {
  const { toast } = useApp();
  const isNew = !user.id;
  const [f, setF] = useState({ username: user.username || '', full_name: user.full_name || '', email: user.email || '', role: user.role || 'cashier', password: '', pin: '', active: user.active ?? 1 });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  async function save() {
    try {
      const body = { ...f };
      if (!body.password) delete body.password;
      if (!body.pin) delete body.pin;
      if (isNew) await post('/users', body); else await put(`/users/${user.id}`, body);
      onSaved();
    } catch (e) { toast(e.message, 'error'); }
  }
  return (
    <Modal open onClose={onClose} title={isNew ? 'Add team member' : user.full_name} width={560}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={save} disabled={!f.full_name || !f.username || (isNew && !f.password)}>Save</Button></>}>
      <div className="form-grid">
        <Field label="Full name"><input value={f.full_name} onChange={set('full_name')} autoFocus /></Field>
        <Field label="Username"><input value={f.username} onChange={set('username')} disabled={!isNew} /></Field>
        <Field label="Email" className="span2"><input value={f.email} onChange={set('email')} /></Field>
        <Field label="Role" className="span2">
          <div className="role-pick">
            {Object.entries(ROLE_INFO).map(([r, info]) => (
              <button type="button" key={r} className={f.role === r ? 'on' : ''} onClick={() => setF({ ...f, role: r })}>
                <info.icon size={18} /><strong>{ROLE_LABELS[r]}</strong><span>{info.text}</span>
              </button>
            ))}
          </div>
        </Field>
        <Field label={isNew ? 'Password' : 'New password'} hint={isNew ? 'At least 6 characters' : 'Leave blank to keep'}><input type="password" value={f.password} onChange={set('password')} /></Field>
        <Field label={user.has_pin ? 'New PIN' : 'Quick PIN'} hint="4 to 6 digits for fast register login"><input inputMode="numeric" maxLength={6} value={f.pin} onChange={(e) => setF({ ...f, pin: e.target.value.replace(/\D/g, '') })} /></Field>
      </div>
      {!isNew && <div className="toggles"><Toggle checked={!!f.active} onChange={(v) => setF({ ...f, active: v ? 1 : 0 })} label="Account active" description="Disabled users cannot sign in" /></div>}
    </Modal>
  );
}
