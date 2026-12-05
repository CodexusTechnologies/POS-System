import { useNavigate } from 'react-router-dom';
import { DollarSign, ShoppingBag, Receipt as ReceiptIcon, TrendingUp, AlertTriangle, ArrowRight, Users } from 'lucide-react';
import { get } from '../lib/api.js';
import { useApp, useLoad } from '../lib/app-context.jsx';
import { money, moneyShort, num, shortDay, time, METHOD_LABELS, pct } from '../lib/format.js';
import { Stat, PageHeader, Spinner, StatusBadge, Button, Empty } from '../components/ui.jsx';
import { AreaChart, BarChart, Donut, BarList } from '../components/Charts.jsx';

const METHOD_COLORS = { card: '#2B2BE0', cash: '#10B981', mobile: '#00C2E0', points: '#F59E0B' };
const change = (a, b) => (b ? (a - b) / b : null);

export default function Dashboard() {
  const { user } = useApp();
  const navigate = useNavigate();
  const { data, loading } = useLoad(() => get('/dashboard'), []);
  if (loading && !data) return <Spinner />;
  const { today, yesterday, month, prevMonth } = data;
  const avg = today.orders ? today.revenue_cents / today.orders : 0;
  const avgY = yesterday.orders ? yesterday.revenue_cents / yesterday.orders : 0;
  const profit = today.revenue_cents - today.tax_cents - today.cost_cents;
  const profitY = yesterday.revenue_cents - yesterday.tax_cents - yesterday.cost_cents;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  const avgByHour = new Map(data.hourlyAvg.map((h) => [h.hour, h.revenue_cents]));
  const todayByHour = new Map(data.hourly.map((h) => [h.hour, h.revenue_cents]));
  const hours = Array.from({ length: 15 }, (_, i) => i + 7).map((h) => ({ hour: h, today: todayByHour.get(h) || 0, avg: Math.round(avgByHour.get(h) || 0) }));

  return (
    <div className="page">
      <PageHeader title={`${greet}, ${user.full_name.split(' ')[0]}`} subtitle="Here is how your store is performing today">
        <Button variant="secondary" onClick={() => navigate('/reports')}>Full reports</Button>
        <Button onClick={() => navigate('/pos')}>Open register</Button>
      </PageHeader>

      <div className="grid-4">
        <Stat label="Revenue today" value={money(today.revenue_cents)} delta={change(today.revenue_cents, yesterday.revenue_cents)} icon={DollarSign} hint="vs same time yesterday" />
        <Stat label="Orders" value={num(today.orders)} delta={change(today.orders, yesterday.orders)} icon={ShoppingBag} tone="cyan" hint={`${num(today.items)} items sold`} />
        <Stat label="Average ticket" value={money(avg)} delta={change(avg, avgY)} icon={ReceiptIcon} tone="green" hint={`${today.customers} loyalty customers`} />
        <Stat label="Gross profit" value={money(profit)} delta={change(profit, profitY)} icon={TrendingUp} tone="amber" hint={today.revenue_cents ? `${pct(profit / (today.revenue_cents - today.tax_cents))} margin` : ''} />
      </div>

      <div className="grid-main">
        <div className="card">
          <div className="card-head">
            <div>
              <h3>Revenue, last 30 days</h3>
              <span className="muted small">{money(month.revenue_cents)} from {num(month.orders)} orders</span>
            </div>
            <span className={`delta ${month.revenue_cents >= prevMonth.revenue_cents ? 'up' : 'down'}`}>
              {month.revenue_cents >= prevMonth.revenue_cents ? '+' : ''}{pct(change(month.revenue_cents, prevMonth.revenue_cents) || 0)} vs previous 30 days
            </span>
          </div>
          <AreaChart data={data.days} x={(d) => d.day} y={(d) => d.revenue_cents} format={(v, full) => (full ? money(v) : moneyShort(v))} formatX={(v) => shortDay(v)} height={280} />
        </div>
        <div className="card">
          <div className="card-head"><h3>Payment mix</h3><span className="muted small">30 days</span></div>
          <Donut data={data.payments} value={(d) => d.amount_cents} label={(d) => METHOD_LABELS[d.method]} color={(d) => METHOD_COLORS[d.method]} format={moneyShort}
            center={{ value: moneyShort(data.payments.reduce((s, p) => s + p.amount_cents, 0)), label: 'collected' }} />
        </div>
      </div>

      <div className="grid-main">
        <div className="card">
          <div className="card-head">
            <div><h3>Sales by hour</h3><span className="muted small">Today compared with your 4 week average</span></div>
            <div className="legend-inline"><span><i style={{ background: 'var(--brand)' }} />Today</span><span><i style={{ background: 'var(--accent-soft-strong)' }} />Average</span></div>
          </div>
          <BarChart data={hours} x={(d) => d.hour} series={[{ key: 'today', label: 'Today', color: 'var(--brand)' }, { key: 'avg', label: 'Average', color: 'var(--accent-soft-strong)' }]}
            format={(v, full) => (full ? money(v) : moneyShort(v))} formatX={(h, full) => (full ? `${h}:00 to ${h + 1}:00` : `${h}`)} />
        </div>
        <div className="card">
          <div className="card-head"><h3>Top products</h3><span className="muted small">30 days</span></div>
          <BarList data={data.topProducts} label={(d) => d.name} value={(d) => d.revenue_cents} format={moneyShort} sub={(d) => `${num(d.qty)} sold`}
            color={(d, i) => ['#2B2BE0', '#3B48F0', '#00B8D9', '#00C2E0', '#10B981', '#34D399'][i]} />
        </div>
      </div>

      <div className="grid-3">
        <div className="card">
          <div className="card-head"><h3>Sales by category</h3><span className="muted small">30 days</span></div>
          <Donut data={data.categories.slice(0, 6)} value={(d) => d.revenue_cents} label={(d) => d.name} color={(d) => d.color} format={moneyShort} size={150} />
        </div>
        <div className="card">
          <div className="card-head">
            <h3><AlertTriangle size={17} className="warn-icon" /> Low stock</h3>
            <button className="link" onClick={() => navigate('/inventory')}>Restock <ArrowRight size={14} /></button>
          </div>
          {data.lowStock.length === 0 ? <Empty title="All stocked up" /> : (
            <ul className="simple-list">
              {data.lowStock.map((p) => (
                <li key={p.id}>
                  <span><strong>{p.name}</strong><span className="muted small block">{p.sku}</span></span>
                  <span className={`stock-pill ${p.stock <= 0 ? 'out' : ''}`}>{p.stock <= 0 ? 'Out' : `${num(p.stock, 1)} ${p.unit}`}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="card">
          <div className="card-head">
            <h3>Latest sales</h3>
            <button className="link" onClick={() => navigate('/sales')}>View all <ArrowRight size={14} /></button>
          </div>
          <ul className="simple-list">
            {data.recent.map((s) => (
              <li key={s.id}>
                <span>
                  <strong>#{s.number}</strong>
                  <span className="muted small block">{time(s.created_at)} · {s.customer_name || 'Walk in'}</span>
                </span>
                <span className="r">
                  <strong>{money(s.total_cents)}</strong>
                  {s.status !== 'completed' && <span className="block"><StatusBadge status={s.status} /></span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="muted small center"><Users size={13} /> Figures are net of refunds and update with every sale.</p>
    </div>
  );
}
