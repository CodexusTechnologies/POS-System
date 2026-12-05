import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ShoppingCart, Receipt, Package, Boxes, Users, Truck, BarChart3, Clock, UserCog, Settings,
  LogOut, Moon, Sun, Timer, ChevronsLeft, ChevronsRight,
} from 'lucide-react';
import { useApp } from '../lib/app-context.jsx';
import { Avatar, Toasts } from './ui.jsx';
import { ROLE_LABELS, time } from '../lib/format.js';

export const NAV = [
  { group: 'Sell', items: [
    { to: '/pos', label: 'Register', icon: ShoppingCart, perm: 'pos.sell' },
    { to: '/sales', label: 'Sales', icon: Receipt, perm: 'sales.view' },
    { to: '/shifts', label: 'Shifts', icon: Clock, perm: 'shifts.manage' },
  ] },
  { group: 'Manage', items: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, perm: 'reports.view' },
    { to: '/products', label: 'Products', icon: Package, perm: 'products.view' },
    { to: '/inventory', label: 'Inventory', icon: Boxes, perm: 'inventory.manage' },
    { to: '/customers', label: 'Customers', icon: Users, perm: 'customers.view' },
    { to: '/purchasing', label: 'Purchasing', icon: Truck, perm: 'suppliers.manage' },
    { to: '/reports', label: 'Reports', icon: BarChart3, perm: 'reports.view' },
  ] },
  { group: 'Admin', items: [
    { to: '/users', label: 'Team', icon: UserCog, perm: 'users.manage' },
    { to: '/settings', label: 'Settings', icon: Settings, perm: 'settings.manage' },
  ] },
];

function Clock2() {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(t);
  }, []);
  return (
    <div className="clock">
      <strong>{now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</strong>
      <span>{now.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })}</span>
    </div>
  );
}

export default function Layout() {
  const { user, can, logout, theme, toggleTheme, shift, settings } = useApp();
  const navigate = useNavigate();
  const loc = useLocation();
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('codexus_nav') === 'min'; } catch { return false; }
  });
  useEffect(() => {
    try { localStorage.setItem('codexus_nav', collapsed ? 'min' : 'full'); } catch { /* ignore */ }
  }, [collapsed]);

  const current = NAV.flatMap((g) => g.items).find((i) => loc.pathname.startsWith(i.to));

  return (
    <div className={`shell ${collapsed ? 'nav-min' : ''}`}>
      <aside className="sidebar">
        <div className="brand">
          <img src="/logo-dark.png" alt="Codexus Technologies" className="brand-full" />
          <img src="/icon-64.png" alt="Codexus" className="brand-mini" />
          <span className="brand-tag">POS</span>
        </div>
        <nav>
          {NAV.map((g) => {
            const items = g.items.filter((i) => can(i.perm));
            if (!items.length) return null;
            return (
              <div key={g.group} className="nav-group">
                <span className="nav-title">{g.group}</span>
                {items.map((i) => (
                  <NavLink key={i.to} to={i.to} className="nav-item" title={i.label}>
                    <i.icon size={19} />
                    <span>{i.label}</span>
                  </NavLink>
                ))}
              </div>
            );
          })}
        </nav>
        <button className="nav-item nav-collapse" onClick={() => setCollapsed((c) => !c)} title="Toggle menu">
          {collapsed ? <ChevronsRight size={19} /> : <ChevronsLeft size={19} />}
          <span>Collapse</span>
        </button>
        <div className="sidebar-user">
          <Avatar name={user.full_name} size={36} color="linear-gradient(135deg,#00E5FF,#2B2BE0)" />
          <div className="sidebar-user-meta">
            <strong>{user.full_name}</strong>
            <span>{ROLE_LABELS[user.role]}</span>
          </div>
          <button className="icon-btn ghost-light" onClick={() => { logout(); navigate('/login'); }} title="Sign out" aria-label="Sign out">
            <LogOut size={18} />
          </button>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-title">
            {current && <current.icon size={20} />}
            <span>{current?.label || 'Codexus POS'}</span>
            <span className="muted store-name">{settings?.store_name}</span>
          </div>
          <div className="topbar-right">
            {can('shifts.manage') && (
              <button className={`shift-chip ${shift ? 'on' : ''}`} onClick={() => navigate('/shifts')}>
                <Timer size={16} />
                {shift ? <>Shift open since {time(shift.opened_at)}</> : 'No open shift'}
              </button>
            )}
            <Clock2 />
            <button className="icon-btn" onClick={toggleTheme} title="Switch theme" aria-label="Switch theme">
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
          </div>
        </header>
        <main className="content">
          <Outlet />
        </main>
      </div>
      <Toasts />
    </div>
  );
}
