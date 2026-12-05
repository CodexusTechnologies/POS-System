import { useEffect } from 'react';
import {
  X, Loader2, Coffee, CupSoda, Croissant, Cookie, ShoppingBasket, Apple, SprayCan, Sparkles, Headphones, Package,
  TrendingUp, TrendingDown, Search, CheckCircle2, AlertTriangle, Info, Shirt, Pill, Beef, Wine, Book, Gift,
} from 'lucide-react';
import { useApp } from '../lib/app-context.jsx';
import { initials } from '../lib/format.js';

export const CATEGORY_ICONS = {
  coffee: Coffee, 'cup-soda': CupSoda, croissant: Croissant, cookie: Cookie, 'shopping-basket': ShoppingBasket,
  apple: Apple, 'spray-can': SprayCan, sparkles: Sparkles, headphones: Headphones, package: Package,
  shirt: Shirt, pill: Pill, beef: Beef, wine: Wine, book: Book, gift: Gift,
};

export function CategoryIcon({ name, size = 18, ...rest }) {
  const Icon = CATEGORY_ICONS[name] || Package;
  return <Icon size={size} {...rest} />;
}

export function Button({ variant = 'primary', size, icon: Icon, loading, children, className = '', ...rest }) {
  return (
    <button className={`btn btn-${variant} ${size ? `btn-${size}` : ''} ${className}`} disabled={loading || rest.disabled} {...rest}>
      {loading ? <Loader2 size={16} className="spin" /> : Icon ? <Icon size={size === 'lg' ? 20 : 16} /> : null}
      {children}
    </button>
  );
}

export function IconButton({ icon: Icon, label, className = '', size = 18, ...rest }) {
  return (
    <button className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      <Icon size={size} />
    </button>
  );
}

export function Modal({ open, onClose, title, subtitle, children, footer, width = 520, className = '' }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={`modal ${className}`} style={{ width }} role="dialog" aria-modal="true">
        {title && (
          <div className="modal-head">
            <div>
              <h3>{title}</h3>
              {subtitle && <p className="muted small">{subtitle}</p>}
            </div>
            <IconButton icon={X} label="Close" onClick={onClose} />
          </div>
        )}
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Drawer({ open, onClose, title, subtitle, children, footer, width = 480 }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="overlay overlay-drawer" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <aside className="drawer" style={{ width }}>
        <div className="modal-head">
          <div>
            <h3>{title}</h3>
            {subtitle && <p className="muted small">{subtitle}</p>}
          </div>
          <IconButton icon={X} label="Close" onClick={onClose} />
        </div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </aside>
    </div>
  );
}

export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`field ${className}`}>
      {label && <span className="field-label">{label}</span>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function SearchInput({ value, onChange, placeholder = 'Search', inputRef, onKeyDown, autoFocus, className = '' }) {
  return (
    <div className={`search ${className}`}>
      <Search size={17} />
      <input ref={inputRef} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} onKeyDown={onKeyDown} autoFocus={autoFocus} />
      {value && <button className="search-clear" onClick={() => onChange('')} aria-label="Clear"><X size={15} /></button>}
    </div>
  );
}

export function Badge({ tone = 'neutral', children, dot }) {
  return <span className={`badge badge-${tone}`}>{dot && <i className="dot" />}{children}</span>;
}

export function StatusBadge({ status }) {
  const map = {
    completed: ['success', 'Completed'],
    partially_refunded: ['warning', 'Part refunded'],
    refunded: ['danger', 'Refunded'],
    ordered: ['info', 'Ordered'],
    received: ['success', 'Received'],
    cancelled: ['neutral', 'Cancelled'],
    draft: ['neutral', 'Draft'],
    open: ['success', 'Open'],
    closed: ['neutral', 'Closed'],
  };
  const [tone, label] = map[status] || ['neutral', status];
  return <Badge tone={tone} dot>{label}</Badge>;
}

export function StockBadge({ product }) {
  if (!product.track_stock) return <Badge tone="neutral">Not tracked</Badge>;
  if (product.stock <= 0) return <Badge tone="danger">Out of stock</Badge>;
  if (product.stock <= product.low_stock) return <Badge tone="warning">{product.stock} left</Badge>;
  return <Badge tone="success">{product.stock} {product.unit}</Badge>;
}

export function Stat({ label, value, delta, icon: Icon, tone = 'brand', hint }) {
  const up = delta !== undefined && delta !== null && delta >= 0;
  return (
    <div className="card stat">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        {Icon && <span className={`stat-icon tone-${tone}`}><Icon size={18} /></span>}
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-foot">
        {delta !== undefined && delta !== null && Number.isFinite(delta) && (
          <span className={`delta ${up ? 'up' : 'down'}`}>
            {up ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
            {Math.abs(delta * 100).toFixed(1)}%
          </span>
        )}
        {hint && <span className="muted small">{hint}</span>}
      </div>
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-head">
      <div>
        <h1>{title}</h1>
        {subtitle && <p className="muted">{subtitle}</p>}
      </div>
      <div className="page-actions">{children}</div>
    </div>
  );
}

export function Tabs({ tabs, value, onChange }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.value} className={`tab ${value === t.value ? 'active' : ''}`} onClick={() => onChange(t.value)}>
          {t.icon && <t.icon size={16} />}
          {t.label}
          {t.count !== undefined && <span className="tab-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Segmented({ options, value, onChange }) {
  return (
    <div className="segmented">
      {options.map((o) => (
        <button key={o.value} className={value === o.value ? 'active' : ''} onClick={() => onChange(o.value)} type="button">
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Empty({ icon: Icon = Package, title, children }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Icon size={26} /></div>
      <strong>{title}</strong>
      {children && <p className="muted">{children}</p>}
    </div>
  );
}

export function Spinner({ label = 'Loading' }) {
  return <div className="spinner-wrap"><Loader2 className="spin" size={22} /> <span className="muted">{label}</span></div>;
}

export function Avatar({ name, size = 34, color }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38, background: color }}>
      {initials(name)}
    </span>
  );
}

export function Toasts() {
  const { toasts } = useApp();
  return (
    <div className="toasts">
      {toasts.map((t) => {
        const Icon = t.type === 'error' ? AlertTriangle : t.type === 'info' ? Info : CheckCircle2;
        return (
          <div key={t.id} className={`toast toast-${t.type}`}>
            <Icon size={18} />
            <span>{t.message}</span>
          </div>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label, description }) {
  return (
    <label className="toggle-row">
      <span>
        <strong>{label}</strong>
        {description && <span className="muted small block">{description}</span>}
      </span>
      <button type="button" className={`switch ${checked ? 'on' : ''}`} onClick={() => onChange(!checked)} aria-pressed={checked}>
        <i />
      </button>
    </label>
  );
}
