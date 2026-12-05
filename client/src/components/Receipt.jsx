import { useApp } from '../lib/app-context.jsx';
import { money, dateTime, METHOD_LABELS, num } from '../lib/format.js';

/** Thermal style 80mm receipt. Used on screen and when printing. */
export default function Receipt({ sale, settings: override }) {
  const app = useApp();
  const s = override || app.settings || {};
  const cashPaid = sale.payments.filter((p) => p.method === 'cash').reduce((a, p) => a + p.amount_cents, 0) + (sale.change_cents || 0);
  return (
    <div className="receipt" id="receipt-print">
      <div className="receipt-head">
        <img src="/logo-light.png" alt="" className="receipt-logo" />
        <strong className="receipt-store">{s.store_name}</strong>
        <span>{s.store_address}</span>
        <span>{s.store_phone}</span>
        {s.tax_id && <span>{s.tax_id}</span>}
        {s.receipt_header && <em>{s.receipt_header}</em>}
      </div>
      <div className="receipt-meta">
        <span>Receipt #{sale.number}</span>
        <span>{dateTime(sale.created_at)}</span>
        <span>Cashier: {sale.cashier_name}</span>
        {sale.customer_name && <span>Customer: {sale.customer_name}</span>}
      </div>
      <table className="receipt-items">
        <tbody>
          {sale.items.map((i) => (
            <tr key={i.id}>
              <td>
                <div>{i.name}</div>
                <small>{num(i.qty, 3)} x {money(i.unit_price_cents)}{i.discount_cents ? `  (less ${money(i.discount_cents)})` : ''}</small>
              </td>
              <td className="r">{money(i.total_cents - i.tax_cents)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="receipt-totals">
        <div><span>Subtotal</span><span>{money(sale.subtotal_cents)}</span></div>
        {sale.discount_cents > 0 && <div><span>Discount</span><span>{money(-sale.discount_cents)}</span></div>}
        <div><span>Tax</span><span>{money(sale.tax_cents)}</span></div>
        <div className="receipt-grand"><span>TOTAL</span><span>{money(sale.total_cents)}</span></div>
        {sale.payments.map((p) => (
          <div key={p.id}><span>{METHOD_LABELS[p.method]}</span><span>{money(p.method === 'cash' ? cashPaid : p.amount_cents)}</span></div>
        ))}
        {sale.change_cents > 0 && <div><span>Change</span><span>{money(sale.change_cents)}</span></div>}
        {sale.refunded_cents > 0 && <div className="receipt-refund"><span>Refunded</span><span>{money(-sale.refunded_cents)}</span></div>}
      </div>
      {(sale.points_earned > 0 || sale.points_redeemed > 0) && (
        <div className="receipt-points">
          {sale.points_earned > 0 && <span>Points earned: {sale.points_earned}</span>}
          {sale.points_redeemed > 0 && <span>Points redeemed: {sale.points_redeemed}</span>}
          {sale.customer_points !== undefined && sale.customer_points !== null && <span>Points balance: {sale.customer_points}</span>}
        </div>
      )}
      <div className="receipt-barcode" aria-hidden="true">
        {String(sale.number).split('').map((d, i) => <i key={i} style={{ width: (Number(d) % 3) + 1 }} />)}
        {String(sale.number).split('').reverse().map((d, i) => <i key={`r${i}`} style={{ width: ((Number(d) + 1) % 3) + 1 }} />)}
      </div>
      <p className="receipt-foot">{s.receipt_footer}</p>
    </div>
  );
}

export function printReceipt() {
  document.body.classList.add('printing-receipt');
  window.print();
  setTimeout(() => document.body.classList.remove('printing-receipt'), 500);
}
