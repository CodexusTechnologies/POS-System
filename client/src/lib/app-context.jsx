import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { get, post, tokenStore, setUnauthorizedHandler } from './api.js';
import { setLocaleSettings } from './format.js';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [session, setSession] = useState(null);
  const [settings, setSettings] = useState(null);
  const [shift, setShift] = useState(null);
  const [booting, setBooting] = useState(true);
  const [toasts, setToasts] = useState([]);
  const [theme, setThemeState] = useState(() => {
    try { return localStorage.getItem('codexus_theme') || 'light'; } catch { return 'light'; }
  });
  const toastId = useRef(0);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem('codexus_theme', theme); } catch { /* ignore */ }
  }, [theme]);

  const toast = useCallback((message, type = 'success') => {
    const id = ++toastId.current;
    setToasts((t) => [...t, { id, message, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  const logout = useCallback(() => {
    tokenStore.set(null);
    setSession(null);
    setShift(null);
  }, []);

  const loadSettings = useCallback(async () => {
    const s = await get('/settings');
    setLocaleSettings(s);
    setSettings(s);
    return s;
  }, []);

  const refreshShift = useCallback(async () => {
    try { setShift(await get('/shifts/current')); } catch { setShift(null); }
  }, []);

  const startSession = useCallback(async (data) => {
    tokenStore.set(data.token);
    await loadSettings();
    setSession({ user: data.user, permissions: data.permissions });
    refreshShift();
  }, [loadSettings, refreshShift]);

  const login = useCallback(async (username, password) => startSession(await post('/auth/login', { username, password })), [startSession]);
  const loginPin = useCallback(async (pin) => startSession(await post('/auth/pin', { pin })), [startSession]);

  useEffect(() => {
    setUnauthorizedHandler(logout);
    (async () => {
      if (tokenStore.get()) {
        try {
          const me = await get('/auth/me');
          await loadSettings();
          setSession({ user: me.user, permissions: me.permissions });
          refreshShift();
        } catch {
          tokenStore.set(null);
        }
      }
      setBooting(false);
    })();
  }, [logout, loadSettings, refreshShift]);

  const value = useMemo(() => ({
    session,
    user: session?.user,
    can: (p) => !!session?.permissions?.includes(p),
    settings,
    setSettings: (s) => { setLocaleSettings(s); setSettings(s); },
    shift,
    refreshShift,
    login,
    loginPin,
    logout,
    booting,
    toast,
    toasts,
    theme,
    toggleTheme: () => setThemeState((t) => (t === 'dark' ? 'light' : 'dark')),
  }), [session, settings, shift, refreshShift, login, loginPin, logout, booting, toast, toasts, theme]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export const useApp = () => useContext(AppContext);

/** Small data loading hook with reload support */
export function useLoad(fn, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true }));
    fn()
      .then((data) => alive && setState({ data, loading: false, error: null }))
      .catch((error) => alive && setState({ data: null, loading: false, error }));
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((t) => t + 1) };
}
