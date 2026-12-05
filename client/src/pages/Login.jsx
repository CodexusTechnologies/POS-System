import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Delete, KeyRound, Lock, User, Zap, ShieldCheck, BarChart3, Boxes } from 'lucide-react';
import { useApp } from '../lib/app-context.jsx';
import { Button, Segmented, Toasts } from '../components/ui.jsx';

export default function Login() {
  const { login, loginPin } = useApp();
  const navigate = useNavigate();
  const [mode, setMode] = useState('password');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (mode === 'pin') await loginPin(pin);
      else await login(username, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err.message);
      setPin('');
    } finally {
      setBusy(false);
    }
  }

  const press = (d) => {
    setError('');
    if (d === 'del') return setPin((p) => p.slice(0, -1));
    setPin((p) => (p.length < 6 ? p + d : p));
  };

  return (
    <div className="login">
      <section className="login-hero">
        <img src="/logo-dark.png" alt="Codexus Technologies" className="login-logo" />
        <h1>Sell faster.<br />Know more.<br /><span>Grow every day.</span></h1>
        <p>Codexus POS brings checkout, inventory, customers and real time analytics together in one beautiful system.</p>
        <ul className="login-points">
          <li><Zap size={18} /> Checkout in seconds with barcode, search and quick keys</li>
          <li><Boxes size={18} /> Live stock with automatic low stock alerts</li>
          <li><BarChart3 size={18} /> Profit, tax and team reports at a glance</li>
          <li><ShieldCheck size={18} /> Role based access, PIN login and full audit trail</li>
        </ul>
        <span className="login-copy">Codexus Technologies</span>
      </section>

      <section className="login-panel">
        <form className="login-card" onSubmit={submit}>
          <img src="/icon-192.png" alt="" className="login-icon" />
          <h2>Welcome back</h2>
          <p className="muted">Sign in to open your register</p>
          <Segmented
            value={mode}
            onChange={(m) => { setMode(m); setError(''); }}
            options={[{ value: 'password', label: 'Password' }, { value: 'pin', label: 'Quick PIN' }]}
          />

          {mode === 'password' ? (
            <>
              <label className="input-icon">
                <User size={18} />
                <input placeholder="Username" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" />
              </label>
              <label className="input-icon">
                <Lock size={18} />
                <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </label>
            </>
          ) : (
            <div className="pin">
              <div className="pin-dots">
                {Array.from({ length: 4 }).map((_, i) => <i key={i} className={pin.length > i ? 'on' : ''} />)}
                {pin.length > 4 && Array.from({ length: pin.length - 4 }).map((_, i) => <i key={`x${i}`} className="on" />)}
              </div>
              <div className="pin-pad">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => <button type="button" key={d} onClick={() => press(d)}>{d}</button>)}
                <button type="button" className="pin-alt" onClick={() => setPin('')}>Clear</button>
                <button type="button" onClick={() => press('0')}>0</button>
                <button type="button" className="pin-alt" onClick={() => press('del')} aria-label="Delete"><Delete size={20} /></button>
              </div>
            </div>
          )}

          {error && <div className="form-error">{error}</div>}
          <Button type="submit" size="lg" icon={KeyRound} loading={busy} className="w100" disabled={mode === 'pin' ? pin.length < 4 : !username || !password}>
            Sign in
          </Button>
          <div className="demo-hint">
            <strong>Demo accounts</strong>
            <span>admin / admin123 (PIN 1111)</span>
            <span>manager / manager123 (PIN 2222)</span>
            <span>cashier / cashier123 (PIN 3333)</span>
          </div>
        </form>
      </section>
      <Toasts />
    </div>
  );
}
