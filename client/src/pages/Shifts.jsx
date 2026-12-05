import { useState } from 'react';
import { PlayCircle, StopCircle, ArrowDownToLine, ArrowUpFromLine, Timer, Banknote, Wallet, Scale } from 'lucide-react';
import { get, post } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { money, dateTime, time, toCents, num, METHOD_LABELS } from '../lib/format.js';
import { PageHeader, Spinner, Button, Modal, Field, StatusBadge, Stat, Empty } from '../components/ui.jsx';

export default function Shifts() {
  const { shift, refreshShift, toast } = useApp();
  const history = useLoad(() => get('/shifts'), [shift?.id, shift?.closed_at]);
  const [modal, setModal] = useState(null);
  const [view, setView] = useState(null);

  const done = async (msg) => {
    setModal(null);
    await refreshShift();
    history.reload();
    toast(msg);
  };

  return (
    <div className="page">
      <PageHeader title="Shifts and cash drawer" subtitle="Open with a float, track cash in and out, and close with a count">
        {shift ? (
          <>
            <Button variant="secondary" icon={ArrowDownToLine} onClick={() => setModal('in')}>Cash in</Button>
            <Button variant="secondary" icon={ArrowUpFromLine} onClick={() => setModal('out')}>Cash out</Button>
            <Button variant="danger" icon={StopCircle} onClick={() => setModal('close')}>Close shift</Button>
          </>
        ) : <Button icon={PlayCircle} onClick={() => setModal('open')}>Open shift</Button>}
      </PageHeader>

      {shift ? (
        <>
          <div className="grid-4">
            <Stat label="Shift started" value={time(shift.opened_at)} icon={Timer} hint={dateTime(shift.opened_at)} />
            <Stat label="Sales this shift" value={money(shift.sales_cents)} icon={Wallet} tone="green" hint={`${num(shift.orders)} orders`} />
            <Stat label="Cash sales" value={money(shift.cash_sales_cents)} icon={Banknote} tone="cyan" hint={`Float ${money(shift.opening_float_cents)}`} />
            <Stat label="Expected in drawer" value={money(shift.expected_cash_now_cents)} icon={Scale} tone="amber" hint="float + cash sales + in, less out and refunds" />
          </div>
          <div className="grid-2">
            <div className="card">
              <div className="card-head"><h3>By payment method</h3></div>
              <ul className="simple-list">
                {shift.by_method.length === 0 && <li className="muted">No payments yet</li>}
                {shift.by_method.map((m) => <li key={m.method}><span>{METHOD_LABELS[m.method]}</span><strong>{money(m.amount_cents)}</strong></li>)}
              </ul>
            </div>
            <div className="card">
              <div className="card-head"><h3>Cash movements</h3></div>
              <ul className="simple-list">
                {shift.movements.length === 0 && <li className="muted">No cash movements yet</li>}
                {shift.movements.map((m) => (
                  <li key={m.id}><span><strong>{m.type === 'in' ? 'Cash in' : 'Cash out'}</strong><span className="muted small block">{time(m.created_at)} · {m.reason || 'No reason'}</span></span><strong className={m.type === 'in' ? 'ok-text' : 'danger-text'}>{money(m.type === 'in' ? m.amount_cents : -m.amount_cents)}</strong></li>
                ))}
              </ul>
            </div>
          </div>
        </>
      ) : (
        <div className="card"><Empty icon={Timer} title="You do not have an open shift">Open a shift to track the cash in your drawer and reconcile at the end of the day.</Empty></div>
      )}

      <div className="card">
        <div className="card-head"><h3>Shift history</h3></div>
        {history.loading && !history.data ? <Spinner /> : (
          <table className="table hover">
            <thead><tr><th>Cashier</th><th>Opened</th><th>Closed</th><th className="r">Orders</th><th className="r">Sales</th><th className="r">Expected cash</th><th className="r">Counted</th><th className="r">Variance</th><th>Status</th></tr></thead>
            <tbody>
              {history.data.slice(0, 40).map((s) => {
                const variance = s.counted_cash_cents !== null ? s.counted_cash_cents - s.expected_cash_cents : null;
                return (
                  <tr key={s.id} onClick={() => setView(s.id)}>
                    <td><strong>{s.user_name}</strong></td>
                    <td>{dateTime(s.opened_at)}</td>
                    <td>{s.closed_at ? time(s.closed_at) : ''}</td>
                    <td className="r">{num(s.orders)}</td>
                    <td className="r">{money(s.sales_cents)}</td>
                    <td className="r">{s.expected_cash_cents !== null ? money(s.expected_cash_cents) : ''}</td>
                    <td className="r">{s.counted_cash_cents !== null ? money(s.counted_cash_cents) : ''}</td>
                    <td className={`r ${variance === null ? '' : variance === 0 ? 'ok-text' : 'danger-text'}`}>{variance === null ? '' : variance === 0 ? 'Balanced' : money(variance)}</td>
                    <td><StatusBadge status={s.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {modal === 'open' && <AmountModal title="Open shift" label="Opening float in the drawer" cta="Open shift" onClose={() => setModal(null)}
        onSubmit={async (cents) => { await post('/shifts/open', { opening_float_cents: cents }); await done('Shift opened. Have a great day!'); }} />}
      {(modal === 'in' || modal === 'out') && <AmountModal title={modal === 'in' ? 'Cash in' : 'Cash out'} label="Amount" withReason cta="Record" onClose={() => setModal(null)}
        onSubmit={async (cents, reason) => { await post('/shifts/cash', { type: modal, amount_cents: cents, reason }); await done('Cash movement recorded'); }} />}
      {modal === 'close' && <AmountModal title="Close shift" label="Counted cash in drawer" expected={shift.expected_cash_now_cents} withReason reasonLabel="Closing notes" cta="Close shift" danger onClose={() => setModal(null)}
        onSubmit={async (cents, notes) => { await post('/shifts/close', { counted_cash_cents: cents, notes }); await done('Shift closed and reconciled'); }} />}
      {view && <ShiftView id={view} onClose={() => setView(null)} />}
    </div>
  );
}

function AmountModal({ title, label, cta, onClose, onSubmit, withReason, reasonLabel = 'Reason', expected, danger }) {
  const { toast } = useApp();
  const [v, setV] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const cents = toCents(v);
  return (
    <Modal open onClose={onClose} title={title} width={440}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} loading={busy} onClick={async () => { setBusy(true); try { await onSubmit(cents, reason); } catch (e) { toast(e.message, 'error'); setBusy(false); } }}>{cta}</Button></>}>
      <div className="stack">
        <Field label={label}><input className="input-xl" type="number" step="0.01" min="0" value={v} onChange={(e) => setV(e.target.value)} autoFocus placeholder="0.00" /></Field>
        {expected !== undefined && (
          <div className={`after-box ${v === '' ? '' : cents === expected ? 'ok' : 'bad'}`}>
            Expected {money(expected)}
            {v !== '' && <strong>{cents === expected ? 'Balanced' : `Variance ${money(cents - expected)}`}</strong>}
          </div>
        )}
        {withReason && <Field label={reasonLabel}><input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>}
      </div>
    </Modal>
  );
}

function ShiftView({ id, onClose }) {
  const { data } = useLoad(() => get(`/shifts/${id}`), [id]);
  return (
    <Modal open onClose={onClose} title={data ? `Shift report, ${data.user_name}` : 'Shift report'} subtitle={data ? `${dateTime(data.opened_at)} to ${data.closed_at ? time(data.closed_at) : 'now'}` : ''} width={520}>
      {!data ? <Spinner /> : (
        <ul className="simple-list">
          <li><span>Opening float</span><strong>{money(data.opening_float_cents)}</strong></li>
          <li><span>Orders</span><strong>{num(data.orders)}</strong></li>
          <li><span>Total sales</span><strong>{money(data.sales_cents)}</strong></li>
          {data.by_method.map((m) => <li key={m.method}><span className="muted">{METHOD_LABELS[m.method]}</span><span>{money(m.amount_cents)}</span></li>)}
          <li><span>Cash refunds</span><span>{money(data.cash_refunds_cents)}</span></li>
          <li><span>Cash in / out</span><span>{money(data.cash_in_cents)} / {money(data.cash_out_cents)}</span></li>
          <li><span>Expected cash</span><strong>{money(data.expected_cash_cents ?? data.expected_cash_now_cents)}</strong></li>
          {data.counted_cash_cents !== null && <li><span>Counted cash</span><strong>{money(data.counted_cash_cents)}</strong></li>}
          {data.notes && <li><span>Notes</span><span>{data.notes}</span></li>}
        </ul>
      )}
    </Modal>
  );
}
