import { useState } from 'react';
import { Download, DollarSign, TrendingUp, Percent, ShoppingBag, Receipt as ReceiptIcon, Tag, Landmark, RotateCcw } from 'lucide-react';
import { get, download } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { money, moneyShort, num, pct, shortDay, isoDay, METHOD_LABELS } from '../lib/format.js';
import { PageHeader, Spinner, Stat, Segmented, Button, Avatar } from '../components/ui.jsx';
import { AreaChart, Donut, BarList, Heatmap } from '../components/Charts.jsx';

const PRESETS = { today: 0, '7d': 6, '30d': 29, '90d': 89 };
const METHOD_COLORS = { card: '#2B2BE0', cash: '#10B981', mobile: '#00C2E0', points: '#F59E0B' };

export default function Reports() {
  const { toast } = useApp();
  const [preset, setPreset] = useState('30d');
  const [from, setFrom] = useState(isoDay(new Date(Date.now() - 29 * 864e5)));
  const [to, setTo] = useState(isoDay());
  const { data, loading } = useLoad(() => get(`/reports/sales?from=${from}&to=${to}`), [from, to]);

  const applyPreset = (p) => {
    setPreset(p);
    if (p !== 'custom') {
      setFrom(isoDay(new Date(Date.now() - PRESETS[p] * 864e5)));
      setTo(isoDay());
    }
  };
  const exp = (type) => download(`/reports/export?type=${type}&from=${from}&to=${to}`, `codexus_${type}_${from}_${to}.csv`).catch((e) => toast(e.message, 'error'));

  return (
    <div className="page">
      <PageHeader title="Reports" subtitle="Sales, profit, tax and team performance">
        <Button variant="secondary" icon={Download} onClick={() => exp('sales')}>Sales CSV</Button>
        <Button variant="secondary" icon={Download} onClick={() => exp('products')}>Products CSV</Button>
      </PageHeader>
      <div className="filters card slim">
        <Segmented value={preset} onChange={applyPreset} options={[{ value: 'today', label: 'Today' }, { value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }, { value: '90d', label: '90 days' }, { value: 'custom', label: 'Custom' }]} />
        <span className="grow" />
        <input type="date" value={from} onChange={(e) => { setPreset('custom'); setFrom(e.target.value); }} />
        <span className="muted">to</span>
        <input type="date" value={to} onChange={(e) => { setPreset('custom'); setTo(e.target.value); }} />
      </div>

      {loading && !data ? <Spinner /> : (() => {
        const s = data.summary;
        return (
          <>
            <div className="grid-4">
              <Stat label="Total collected" value={money(s.net_cents)} icon={DollarSign} hint={`${num(s.orders)} orders, incl. tax, less refunds`} />
              <Stat label="Gross profit" value={money(s.profit_cents)} icon={TrendingUp} tone="green" hint={`${pct(s.margin)} margin`} />
              <Stat label="Average ticket" value={money(s.avg_ticket_cents)} icon={ReceiptIcon} tone="cyan" hint={`${num(s.items, 0)} items sold`} />
              <Stat label="Unique customers" value={num(s.customers)} icon={ShoppingBag} tone="amber" hint="with loyalty accounts" />
            </div>
            <div className="grid-4 small-stats">
              <Stat label="Gross sales" value={money(s.gross_cents)} icon={Landmark} hint="before discounts and tax" />
              <Stat label="Discounts given" value={money(s.discount_cents)} icon={Tag} tone="amber" />
              <Stat label="Tax collected" value={money(s.tax_cents)} icon={Percent} tone="cyan" />
              <Stat label="Refunds" value={money(s.refunded_cents)} icon={RotateCcw} tone="red" />
            </div>

            <div className="card">
              <div className="card-head"><h3>Daily net sales</h3><span className="muted small">{shortDay(data.from)} to {shortDay(data.to)}</span></div>
              <AreaChart data={data.daily} x={(d) => d.day} y={(d) => d.revenue_cents} format={(v, full) => (full ? money(v) : moneyShort(v))} formatX={(v) => shortDay(v)} height={260} />
            </div>

            <div className="grid-2">
              <div className="card">
                <div className="card-head"><h3>Categories</h3></div>
                <table className="table compact">
                  <thead><tr><th>Category</th><th className="r">Units</th><th className="r">Revenue</th><th className="r">Share</th></tr></thead>
                  <tbody>
                    {data.byCategory.map((c) => (
                      <tr key={c.name}>
                        <td><span className="dot-label"><i style={{ background: c.color }} />{c.name}</span></td>
                        <td className="r">{num(c.qty, 0)}</td>
                        <td className="r"><strong>{money(c.revenue_cents)}</strong></td>
                        <td className="r muted">{pct(c.revenue_cents / (s.total_cents || 1), 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="card">
                <div className="card-head"><h3>Payment methods</h3></div>
                <Donut data={data.byPayment} value={(d) => d.amount_cents} label={(d) => `${METHOD_LABELS[d.method]} (${num(d.count)})`} color={(d) => METHOD_COLORS[d.method]} format={moneyShort} />
              </div>
            </div>

            <div className="grid-2">
              <div className="card">
                <div className="card-head"><h3>Best sellers</h3><span className="muted small">by revenue</span></div>
                <table className="table compact">
                  <thead><tr><th>#</th><th>Product</th><th className="r">Units</th><th className="r">Revenue</th><th className="r">Profit</th></tr></thead>
                  <tbody>
                    {data.topProducts.slice(0, 12).map((p, i) => (
                      <tr key={p.name}><td className="muted">{i + 1}</td><td><strong>{p.name}</strong></td><td className="r">{num(p.qty, 1)}</td><td className="r">{money(p.revenue_cents)}</td><td className="r ok-text">{money(p.profit_cents)}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="stack">
                <div className="card">
                  <div className="card-head"><h3>Team performance</h3></div>
                  <ul className="simple-list">
                    {data.byCashier.map((c) => (
                      <li key={c.name}>
                        <span className="prod-cell"><Avatar name={c.name} size={32} /><span><strong>{c.name}</strong><span className="muted small block">{num(c.orders)} orders, avg {money(c.avg_cents)}</span></span></span>
                        <strong>{money(c.revenue_cents)}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="card">
                  <div className="card-head"><h3>Tax summary</h3></div>
                  <table className="table compact">
                    <thead><tr><th>Rate</th><th className="r">Taxable sales</th><th className="r">Tax</th></tr></thead>
                    <tbody>
                      {data.byTax.map((t) => <tr key={t.tax_rate}><td>{t.tax_rate}%</td><td className="r">{money(t.taxable_cents)}</td><td className="r"><strong>{money(t.tax_cents)}</strong></td></tr>)}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="grid-2">
              <div className="card">
                <div className="card-head"><div><h3>Busiest times</h3><span className="muted small">Revenue by weekday and hour. Use it to plan staff.</span></div></div>
                <Heatmap cells={data.heatmap} format={money} />
              </div>
              <div className="card">
                <div className="card-head"><h3>Category mix</h3></div>
                <BarList data={data.byCategory} label={(d) => d.name} value={(d) => d.revenue_cents} format={moneyShort} color={(d) => d.color}
                  sub={(d) => `${pct((d.revenue_cents - d.cost_cents) / (d.revenue_cents || 1), 0)} margin`} />
              </div>
            </div>
          </>
        );
      })()}
    </div>
  );
}
