import { formatMoney } from '@shared/pricing.js';

let currency = 'USD';
let locale = 'en-US';

export function setLocaleSettings(s) {
  if (s?.currency) currency = s.currency;
  if (s?.locale) locale = s.locale;
}

export const money = (cents) => formatMoney(cents, currency, locale);

export function moneyShort(cents) {
  const v = (Number(cents) || 0) / 100;
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, notation: 'compact', maximumFractionDigits: 1 }).format(v);
  } catch {
    return money(cents);
  }
}

export const currencySymbol = () => {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency }).formatToParts(0).find((p) => p.type === 'currency')?.value || currency;
  } catch {
    return currency;
  }
};

export const num = (n, d = 0) => new Intl.NumberFormat(locale, { maximumFractionDigits: d }).format(Number(n) || 0);

export const pct = (n, d = 1) => `${(Number(n) * 100).toFixed(d)}%`;

const parse = (s) => (s instanceof Date ? s : new Date(String(s).replace(' ', 'T')));

export const dateTime = (s) => (s ? parse(s).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' }) : '');
export const date = (s) => (s ? parse(s).toLocaleDateString(locale, { dateStyle: 'medium' }) : '');
export const time = (s) => (s ? parse(s).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }) : '');
export const shortDay = (s) => parse(s).toLocaleDateString(locale, { month: 'short', day: 'numeric' });

export function relative(s) {
  if (!s) return 'Never';
  const diff = (Date.now() - parse(s).getTime()) / 1000;
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)} min ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} h ago`;
  if (diff < 86400 * 7) return `${Math.floor(diff / 86400)} d ago`;
  return date(s);
}

export const toCents = (v) => Math.round((Number(String(v).replace(/[^0-9.]/g, '')) || 0) * 100);
export const fromCents = (c) => ((Number(c) || 0) / 100).toFixed(2);

export const isoDay = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

export const initials = (name = '') => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase();

export const METHOD_LABELS = { cash: 'Cash', card: 'Card', mobile: 'Mobile wallet', points: 'Loyalty points' };
export const ROLE_LABELS = { admin: 'Administrator', manager: 'Manager', cashier: 'Cashier' };
