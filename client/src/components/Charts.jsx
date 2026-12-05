import { useEffect, useRef, useState } from 'react';

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    if (!ref.current) return undefined;
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

function niceMax(v) {
  if (v <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  const n = v / p;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10;
  return step * p;
}

/** Smooth area chart with hover tooltip */
export function AreaChart({ data, x, y, height = 260, format = (v) => v, formatX = (v) => v, color = 'var(--brand)' }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const pad = { l: 56, r: 12, t: 14, b: 28 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const max = niceMax(Math.max(...data.map(y), 0) * 1.08);
  const px = (i) => pad.l + (data.length <= 1 ? iw / 2 : (i / (data.length - 1)) * iw);
  const py = (v) => pad.t + ih - (v / max) * ih;
  const pts = data.map((d, i) => [px(i), py(y(d))]);
  const line = pts.reduce((acc, [cx, cy], i) => {
    if (i === 0) return `M${cx},${cy}`;
    const [x0, y0] = pts[i - 1];
    const mx = (x0 + cx) / 2;
    return `${acc} C${mx},${y0} ${mx},${cy} ${cx},${cy}`;
  }, '');
  const area = pts.length ? `${line} L${pts[pts.length - 1][0]},${pad.t + ih} L${pts[0][0]},${pad.t + ih} Z` : '';
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);
  const step = Math.ceil(data.length / Math.max(2, Math.floor(iw / 70)));
  const gid = useRef(`g${Math.random().toString(36).slice(2)}`).current;

  return (
    <div ref={ref} className="chart" onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const mx = e.clientX - rect.left - pad.l;
          const i = Math.round((mx / iw) * (data.length - 1));
          setHover(i >= 0 && i < data.length ? i : null);
        }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.28" />
            <stop offset="100%" stopColor={color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={py(t)} y2={py(t)} className="grid" />
            <text x={pad.l - 10} y={py(t) + 4} textAnchor="end" className="axis">{format(t)}</text>
          </g>
        ))}
        {data.map((d, i) => ((i % step === 0 && data.length - 1 - i >= step * 0.6) || i === data.length - 1) && (
          <text key={i} x={px(i)} y={height - 8} textAnchor="middle" className="axis">{formatX(x(d))}</text>
        ))}
        <path d={area} fill={`url(#${gid})`} />
        <path d={line} fill="none" stroke={color} strokeWidth="2.5" strokeLinecap="round" />
        {hover !== null && pts[hover] && (
          <g>
            <line x1={pts[hover][0]} x2={pts[hover][0]} y1={pad.t} y2={pad.t + ih} className="crosshair" />
            <circle cx={pts[hover][0]} cy={pts[hover][1]} r="5" fill="var(--surface)" stroke={color} strokeWidth="2.5" />
          </g>
        )}
      </svg>
      {hover !== null && data[hover] && (
        <div className="chart-tip" style={{ left: Math.min(pts[hover][0] + 12, width - 150), top: Math.max(pts[hover][1] - 50, 0) }}>
          <span className="muted small">{formatX(x(data[hover]), true)}</span>
          <strong>{format(y(data[hover]), true)}</strong>
        </div>
      )}
    </div>
  );
}

/** Grouped vertical bars. series: [{ key, label, color }] */
export function BarChart({ data, x, series, height = 240, format = (v) => v, formatX = (v) => v }) {
  const [ref, width] = useWidth();
  const [hover, setHover] = useState(null);
  const pad = { l: 52, r: 8, t: 12, b: 28 };
  const iw = width - pad.l - pad.r;
  const ih = height - pad.t - pad.b;
  const max = niceMax(Math.max(...data.flatMap((d) => series.map((s) => d[s.key] || 0)), 0) * 1.08);
  const band = iw / Math.max(1, data.length);
  const bw = Math.min(22, (band * 0.72) / series.length);
  const py = (v) => pad.t + ih - (v / max) * ih;
  return (
    <div ref={ref} className="chart" onMouseLeave={() => setHover(null)}>
      <svg width={width} height={height}>
        {[0, 0.5, 1].map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={width - pad.r} y1={py(t * max)} y2={py(t * max)} className="grid" />
            <text x={pad.l - 10} y={py(t * max) + 4} textAnchor="end" className="axis">{format(t * max)}</text>
          </g>
        ))}
        {data.map((d, i) => {
          const cx = pad.l + band * i + band / 2;
          return (
            <g key={i} onMouseEnter={() => setHover(i)}>
              <rect x={pad.l + band * i} y={pad.t} width={band} height={ih} fill="transparent" />
              {series.map((s, si) => {
                const v = d[s.key] || 0;
                const bx = cx - (bw * series.length) / 2 + si * bw + 1;
                return <rect key={s.key} x={bx} y={py(v)} width={bw - 2} height={Math.max(0, pad.t + ih - py(v))} rx="4" fill={s.color} opacity={hover === null || hover === i ? 1 : 0.45} />;
              })}
              {(data.length <= 16 || i % 2 === 0) && <text x={cx} y={height - 8} textAnchor="middle" className="axis">{formatX(x(d))}</text>}
            </g>
          );
        })}
      </svg>
      {hover !== null && (
        <div className="chart-tip" style={{ left: Math.min(pad.l + band * hover + band, width - 170), top: 8 }}>
          <span className="muted small">{formatX(x(data[hover]), true)}</span>
          {series.map((s) => (
            <span key={s.key} className="tip-row"><i style={{ background: s.color }} />{s.label}<strong>{format(data[hover][s.key] || 0, true)}</strong></span>
          ))}
        </div>
      )}
    </div>
  );
}

/** Donut with legend */
export function Donut({ data, value, label, color, format = (v) => v, size = 168, center }) {
  const total = data.reduce((s, d) => s + value(d), 0) || 1;
  const r = size / 2 - 12;
  const c = 2 * Math.PI * r;
  let offset = 0;
  return (
    <div className="donut">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--line)" strokeWidth="18" />
        {data.map((d, i) => {
          const len = (value(d) / total) * c;
          const el = (
            <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color(d, i)} strokeWidth="18"
              strokeDasharray={`${Math.max(0, len - 2)} ${c}`} strokeDashoffset={-offset} transform={`rotate(-90 ${size / 2} ${size / 2})`} />
          );
          offset += len;
          return el;
        })}
        {center && (
          <>
            <text x="50%" y="47%" textAnchor="middle" className="donut-value">{center.value}</text>
            <text x="50%" y="60%" textAnchor="middle" className="axis">{center.label}</text>
          </>
        )}
      </svg>
      <ul className="legend">
        {data.map((d, i) => (
          <li key={i}>
            <i style={{ background: color(d, i) }} />
            <span>{label(d)}</span>
            <strong>{format(value(d))}</strong>
            <em>{((value(d) / total) * 100).toFixed(0)}%</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal ranked bars */
export function BarList({ data, label, value, format = (v) => v, color = 'var(--brand)', sub }) {
  const max = Math.max(...data.map(value), 1);
  return (
    <ul className="barlist">
      {data.map((d, i) => (
        <li key={i}>
          <div className="barlist-row">
            <span className="barlist-label">{label(d)}{sub && <em className="muted small"> {sub(d)}</em>}</span>
            <strong>{format(value(d))}</strong>
          </div>
          <div className="barlist-track"><div style={{ width: `${(value(d) / max) * 100}%`, background: typeof color === 'function' ? color(d, i) : color }} /></div>
        </li>
      ))}
    </ul>
  );
}

/** Weekday by hour heatmap */
export function Heatmap({ cells, format = (v) => v }) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const hours = Array.from({ length: 15 }, (_, i) => i + 7);
  const map = new Map(cells.map((c) => [`${c.weekday}-${c.hour}`, c]));
  const max = Math.max(...cells.map((c) => c.revenue_cents), 1);
  return (
    <div className="heatmap">
      <div className="heat-row heat-head">
        <span />
        {hours.map((h) => <span key={h}>{h}</span>)}
      </div>
      {[1, 2, 3, 4, 5, 6, 0].map((d) => (
        <div key={d} className="heat-row">
          <span className="muted small">{days[d]}</span>
          {hours.map((h) => {
            const c = map.get(`${d}-${h}`);
            const v = c ? c.revenue_cents / max : 0;
            return <span key={h} className="heat-cell" title={c ? `${days[d]} ${h}:00, ${c.orders} orders, ${format(c.revenue_cents)}` : 'No sales'} style={{ background: v ? `rgba(var(--brand-rgb), ${0.08 + v * 0.92})` : 'var(--line)' }} />;
          })}
        </div>
      ))}
    </div>
  );
}

export function Sparkline({ values, width = 120, height = 36, color = 'var(--accent-strong)' }) {
  if (!values.length) return null;
  const max = Math.max(...values, 1);
  const pts = values.map((v, i) => `${(i / Math.max(1, values.length - 1)) * width},${height - (v / max) * (height - 4) - 2}`).join(' ');
  return (
    <svg width={width} height={height} className="sparkline">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
