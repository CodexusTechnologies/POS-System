import { useEffect, useState } from 'react';
import { Printer, RotateCcw, Receipt as ReceiptIcon, Download } from 'lucide-react';
import { get, post, download } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { money, dateTime, num, isoDay, METHOD_LABELS } from '../lib/format.js';
import { PageHeader, SearchInput, StatusBadge, Spinner, Empty, Drawer, Button, Modal, Field, Badge, Segmented } from '../components/ui.jsx';
import Receipt, { printReceipt } from '../components/Receipt.jsx';

export default function Sales() {
  const { can, toast } = useApp();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [method, setMethod] = useState('');
  const [from, setFrom] = useState(isoDay(new Date(Date.now() - 6 * 864e5)));
  const [to, setTo] = useState(isoDay());
  const [page, setPage] = useState(0);
  const [openId, setOpenId] = useState(null);
  const [debounced, setDebounced] = useState('');
  useEffect(() => { const t = setTimeout(() => setDebounced(q), 250); return () => clearTimeout(t); }, [q]);
  useEffect(() => setPage(0), [debounced, status, method, from, to]);

  const params = new URLSearchParams({ q: debounced, status, method, from, to, limit: 25, offset: page * 25 });
  const { data, loading, reload } = useLoad(() => get(`/sales?${params}`), [params.toString()]);

  return (
    <div className="page">
      <PageHeader title="Sales" subtitle="Every receipt, searchable and refundable">
        {can('reports.view') && <Button variant="secondary" icon={Download} onClick={() => download(`/reports/export?type=sales&from=${from}&to=${to}`, `sales_${from}_${to}.csv`).catch((e) => toast(e.message, 'error'))}>Export CSV</Button>}
      </PageHeader>
      <div className="card">
        <div className="filters">
          <SearchInput value={q} onChange={setQ} placeholder="Receipt number, customer or phone" className="grow" />
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="muted">to</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All statuses</option>
            <option value="completed">Completed</option>
            <option value="partially_refunded">Part refunded</option>
            <option value="refunded">Refunded</option>
          </select>
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="">All payments</option>
            {Object.entries(METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {loading && !data ? <Spinner /> : data.rows.length === 0 ? <Empty icon={ReceiptIcon} title="No sales match these filters" /> : (
          <>
            <div className="summary-strip">
              <span><strong>{num(data.count)}</strong> sales</span>
              <span><strong>{money(data.net_cents)}</strong> net revenue</span>
            </div>
            <table className="table hover">
              <thead>
                <tr><th>Receipt</th><th>Date</th><th>Customer</th><th>Cashier</th><th>Payment</th><th className="r">Items</th><th className="r">Total</th><th>Status</th></tr>
              </thead>
              <tbody>
                {data.rows.map((s) => (
                  <tr key={s.id} onClick={() => setOpenId(s.id)}>
                    <td><strong>#{s.number}</strong></td>
                    <td>{dateTime(s.created_at)}</td>
                    <td>{s.customer_name || <span className="muted">Walk in</span>}</td>
                    <td>{s.cashier_name}</td>
                    <td><span className="methods">{(s.methods || '').split(',').filter(Boolean).map((m) => <Badge key={m} tone={m}>{METHOD_LABELS[m]}</Badge>)}</span></td>
                    <td className="r">{num(s.item_count, 2)}</td>
                    <td className="r"><strong>{money(s.total_cents)}</strong>{s.refunded_cents > 0 && <span className="muted small block">less {money(s.refunded_cents)}</span>}</td>
                    <td><StatusBadge status={s.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="pager">
              <span className="muted small">Showing {page * 25 + 1} to {page * 25 + data.rows.length} of {num(data.count)}</span>
              <Button variant="ghost" size="sm" disabled={page === 0} onClick={() => setPage(page - 1)}>Previous</Button>
              <Button variant="ghost" size="sm" disabled={(page + 1) * 25 >= data.count} onClick={() => setPage(page + 1)}>Next</Button>
            </div>
          </>
        )}
      </div>
      {openId && <SaleDrawer id={openId} onClose={() => setOpenId(null)} onChanged={reload} />}
    </div>
  );
}

export function SaleDrawer({ id, onClose, onChanged }) {
  const { can } = useApp();
  const [sale, setSale] = useState(null);
  const [refunding, setRefunding] = useState(false);
  useEffect(() => { get(`/sales/${id}`).then(setSale); }, [id]);
  return (
    <Drawer open onClose={onClose} title={sale ? `Receipt #${sale.number}` : 'Loading'} subtitle={sale ? dateTime(sale.created_at) : ''} width={460}
      footer={sale && (
        <>
          {can('sales.refund') && sale.status !== 'refunded' && <Button variant="danger-ghost" icon={RotateCcw} onClick={() => setRefunding(true)}>Refund</Button>}
          <span className="grow" />
          <Button variant="secondary" icon={Printer} onClick={printReceipt}>Print</Button>
        </>
      )}>
      {!sale ? <Spinner /> : (
        <>
          <div className="row gap wrap mb">
            <StatusBadge status={sale.status} />
            {sale.note && <Badge tone="info">Note: {sale.note}</Badge>}
          </div>
          <div className="receipt-wrap inline"><Receipt sale={sale} /></div>
          {sale.refunds.length > 0 && (
            <div className="card subtle mt">
              <h4>Refund history</h4>
              {sale.refunds.map((r) => (
                <div key={r.id} className="row between small">
                  <span>{dateTime(r.created_at)} by {r.user_name}{r.reason ? `, ${r.reason}` : ''}</span>
                  <strong>{money(r.amount_cents)}</strong>
                </div>
              ))}
            </div>
          )}
        </>
      )}
      {refunding && sale && (
        <RefundModal sale={sale} onClose={() => setRefunding(false)} onDone={(s) => { setSale(s); setRefunding(false); onChanged?.(); }} />
      )}
    </Drawer>
  );
}

function RefundModal({ sale, onClose, onDone }) {
  const { toast } = useApp();
  const [qty, setQty] = useState(() => Object.fromEntries(sale.items.map((i) => [i.id, i.qty - i.refunded_qty])));
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState(sale.payments[0]?.method || 'cash');
  const [restock, setRestock] = useState(true);
  const [busy, setBusy] = useState(false);
  const amount = sale.items.reduce((s, i) => s + Math.round((i.total_cents * (Number(qty[i.id]) || 0)) / i.qty), 0);

  async function submit() {
    setBusy(true);
    try {
      const s = await post(`/sales/${sale.id}/refund`, {
        items: sale.items.map((i) => ({ sale_item_id: i.id, qty: Number(qty[i.id]) || 0 })).filter((i) => i.qty > 0),
        reason, method, restock,
      });
      toast(`Refunded ${money(amount)}`);
      onDone(s);
    } catch (e) {
      toast(e.message, 'error');
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title="Refund items" subtitle={`Receipt #${sale.number}`} width={560}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" icon={RotateCcw} loading={busy} disabled={amount <= 0} onClick={submit}>Refund {money(amount)}</Button></>}>
      <table className="table compact">
        <thead><tr><th>Item</th><th className="r">Sold</th><th className="r">Refund qty</th></tr></thead>
        <tbody>
          {sale.items.map((i) => {
            const left = i.qty - i.refunded_qty;
            return (
              <tr key={i.id}>
                <td>{i.name}<span className="muted small block">{money(i.total_cents)}</span></td>
                <td className="r">{num(i.qty, 3)}{i.refunded_qty > 0 && <span className="muted small block">{num(i.refunded_qty, 3)} refunded</span>}</td>
                <td className="r"><input className="qty-input" type="number" min="0" max={left} step="any" disabled={left <= 0} value={qty[i.id]} onChange={(e) => setQty({ ...qty, [i.id]: Math.min(left, Math.max(0, Number(e.target.value))) })} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="form-grid mt">
        <Field label="Refund to">
          <select value={method} onChange={(e) => setMethod(e.target.value)}>
            {Object.entries(METHOD_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <Field label="Stock">
          <Segmented value={restock ? 'y' : 'n'} onChange={(v) => setRestock(v === 'y')} options={[{ value: 'y', label: 'Return to stock' }, { value: 'n', label: 'Write off' }]} />
        </Field>
        <Field label="Reason" className="span2"><input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Damaged, wrong item, changed mind" /></Field>
      </div>
    </Modal>
  );
}
