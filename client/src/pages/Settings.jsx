import { useState } from 'react';
import { Store, Percent, ReceiptText, Gift, Cog, DatabaseBackup, ScrollText, Save, Download } from 'lucide-react';
import { get, put, download } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { dateTime, money } from '../lib/format.js';
import { PageHeader, Button, Field, Toggle, Tabs, Spinner, Badge } from '../components/ui.jsx';
import Receipt from '../components/Receipt.jsx';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'LKR', 'INR', 'AUD', 'CAD', 'SGD', 'AED', 'JPY', 'CNY', 'ZAR', 'NZD', 'MYR'];
const LOCALES = [['en-US', 'English (United States)'], ['en-GB', 'English (United Kingdom)'], ['en-LK', 'English (Sri Lanka)'], ['en-IN', 'English (India)'], ['de-DE', 'Deutsch'], ['fr-FR', 'Francais'], ['es-ES', 'Espanol'], ['ja-JP', 'Japanese']];

const SAMPLE = {
  number: '100512', created_at: new Date().toISOString(), cashier_name: 'Amara Silva', customer_name: 'Emily Carter', customer_points: 412,
  items: [
    { id: 1, name: 'Caffe Latte', qty: 2, unit_price_cents: 420, total_cents: 907, tax_cents: 67, discount_cents: 0 },
    { id: 2, name: 'Butter Croissant', qty: 1, unit_price_cents: 290, total_cents: 313, tax_cents: 23, discount_cents: 0 },
  ],
  subtotal_cents: 1130, discount_cents: 0, tax_cents: 90, total_cents: 1220, change_cents: 280, refunded_cents: 0, points_earned: 12, points_redeemed: 0,
  payments: [{ id: 1, method: 'cash', amount_cents: 1220 }],
};

export default function SettingsPage() {
  const { settings, setSettings, toast } = useApp();
  const [tab, setTab] = useState('store');
  const [f, setF] = useState(settings);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const flag = (k) => (v) => setF({ ...f, [k]: v ? 'true' : 'false' });

  async function save() {
    setBusy(true);
    try {
      const s = await put('/settings', f);
      setSettings(s);
      toast('Settings saved');
    } catch (e) { toast(e.message, 'error'); }
    setBusy(false);
  }

  return (
    <div className="page">
      <PageHeader title="Settings" subtitle="Make Codexus POS yours">
        {tab !== 'audit' && tab !== 'backup' && <Button icon={Save} loading={busy} onClick={save}>Save changes</Button>}
      </PageHeader>
      <div className="settings">
        <div className="card settings-nav">
          <Tabs value={tab} onChange={setTab} tabs={[
            { value: 'store', label: 'Store profile', icon: Store },
            { value: 'tax', label: 'Tax and currency', icon: Percent },
            { value: 'receipt', label: 'Receipt', icon: ReceiptText },
            { value: 'loyalty', label: 'Loyalty', icon: Gift },
            { value: 'ops', label: 'Operations', icon: Cog },
            { value: 'backup', label: 'Backup', icon: DatabaseBackup },
            { value: 'audit', label: 'Audit log', icon: ScrollText },
          ]} />
        </div>
        <div className="card settings-body">
          {tab === 'store' && (
            <div className="form-grid">
              <Field label="Store name" className="span2"><input value={f.store_name} onChange={set('store_name')} /></Field>
              <Field label="Address" className="span2"><input value={f.store_address} onChange={set('store_address')} /></Field>
              <Field label="Phone"><input value={f.store_phone} onChange={set('store_phone')} /></Field>
              <Field label="Email"><input value={f.store_email} onChange={set('store_email')} /></Field>
              <Field label="Tax or business registration number" className="span2"><input value={f.tax_id} onChange={set('tax_id')} /></Field>
            </div>
          )}
          {tab === 'tax' && (
            <>
              <div className="form-grid">
                <Field label="Currency">
                  <select value={f.currency} onChange={set('currency')}>{CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select>
                </Field>
                <Field label="Number and date format">
                  <select value={f.locale} onChange={set('locale')}>{LOCALES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                </Field>
                <Field label="Default tax rate for new products (%)"><input type="number" step="0.01" value={f.default_tax_rate} onChange={set('default_tax_rate')} /></Field>
              </div>
              <div className="toggles">
                <Toggle checked={f.tax_inclusive === 'true'} onChange={flag('tax_inclusive')} label="Prices include tax" description="Turn on if your shelf prices already include VAT or GST" />
              </div>
            </>
          )}
          {tab === 'receipt' && (
            <div className="receipt-settings">
              <div className="form-grid one">
                <Field label="Header message"><input value={f.receipt_header} onChange={set('receipt_header')} /></Field>
                <Field label="Footer message"><textarea rows={4} value={f.receipt_footer} onChange={set('receipt_footer')} /></Field>
                <p className="muted small">Receipts print on 58mm and 80mm thermal printers or any A4 printer through the browser print dialog.</p>
              </div>
              <div className="receipt-wrap inline"><Receipt sale={SAMPLE} settings={f} /></div>
            </div>
          )}
          {tab === 'loyalty' && (
            <>
              <div className="toggles">
                <Toggle checked={f.loyalty_enabled === 'true'} onChange={flag('loyalty_enabled')} label="Loyalty program" description="Customers earn points on every purchase and redeem them at checkout" />
              </div>
              <div className="form-grid">
                <Field label="Points earned per 1 unit of currency"><input type="number" step="0.1" value={f.loyalty_earn_per_unit} onChange={set('loyalty_earn_per_unit')} /></Field>
                <Field label="Value of 1 point (in cents)"><input type="number" value={f.loyalty_point_value_cents} onChange={set('loyalty_point_value_cents')} /></Field>
              </div>
              <p className="muted">A customer spending {money(10000)} earns {Math.floor(100 * Number(f.loyalty_earn_per_unit || 0))} points, worth {money(Math.floor(100 * Number(f.loyalty_earn_per_unit || 0)) * Number(f.loyalty_point_value_cents || 0))} on their next visit.</p>
            </>
          )}
          {tab === 'ops' && (
            <div className="toggles">
              <Toggle checked={f.allow_negative_stock === 'true'} onChange={flag('allow_negative_stock')} label="Allow selling when out of stock" description="Useful while you are still counting your inventory" />
              <Toggle checked={f.require_shift === 'true'} onChange={flag('require_shift')} label="Require an open shift to sell" description="Cashiers must open a shift with a float before using the register" />
            </div>
          )}
          {tab === 'backup' && <Backup />}
          {tab === 'audit' && <Audit />}
        </div>
      </div>
    </div>
  );
}

function Backup() {
  const { toast } = useApp();
  return (
    <div className="stack">
      <h3>Database backup</h3>
      <p className="muted">Download a complete, consistent copy of your store database. Keep backups somewhere safe, such as cloud storage. To restore, stop the server and replace the database file.</p>
      <div><Button icon={Download} onClick={() => download('/system/backup', `codexus-pos-backup-${new Date().toISOString().slice(0, 10)}.db`).then(() => toast('Backup downloaded')).catch((e) => toast(e.message, 'error'))}>Download backup</Button></div>
    </div>
  );
}

function Audit() {
  const { data, loading } = useLoad(() => get('/audit?limit=300'), []);
  if (loading && !data) return <Spinner />;
  return (
    <table className="table compact">
      <thead><tr><th>When</th><th>User</th><th>Action</th><th>Details</th></tr></thead>
      <tbody>
        {data.map((a) => (
          <tr key={a.id}>
            <td>{dateTime(a.created_at)}</td>
            <td>{a.user_name || 'System'}</td>
            <td><Badge tone={a.action.includes('refund') || a.action.includes('delete') ? 'warning' : 'info'}>{a.action.replace(/[._]/g, ' ')}</Badge></td>
            <td className="muted small mono">{a.details ? a.details.slice(0, 90) : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
