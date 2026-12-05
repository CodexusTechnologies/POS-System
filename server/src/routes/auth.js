import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { all, get, run, audit, getSettings } from '../db/index.js';
import { authenticate, signToken, permissionsFor } from '../middleware/auth.js';
import { h, HttpError, requireFields } from '../middleware/errors.js';

const router = Router();

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 50, standardHeaders: true, legacyHeaders: false });

function session(user) {
  run("UPDATE users SET last_login_at = datetime('now','localtime') WHERE id = ?", user.id);
  audit(user.id, 'auth.login', 'user', user.id);
  return {
    token: signToken(user),
    user: { id: user.id, username: user.username, full_name: user.full_name, role: user.role },
    permissions: permissionsFor(user.role),
  };
}

router.post('/login', limiter, h((req, res) => {
  requireFields(req.body, ['username', 'password']);
  const user = get('SELECT * FROM users WHERE username = ? AND active = 1', String(req.body.username).trim());
  if (!user || !bcrypt.compareSync(String(req.body.password), user.password_hash)) {
    throw new HttpError(401, 'Incorrect username or password');
  }
  res.json(session(user));
}));

router.post('/pin', limiter, h((req, res) => {
  const pin = String(req.body.pin || '');
  if (!/^\d{4,6}$/.test(pin)) throw new HttpError(400, 'Enter your 4 to 6 digit PIN');
  const users = all('SELECT * FROM users WHERE active = 1 AND pin_hash IS NOT NULL');
  const user = users.find((u) => bcrypt.compareSync(pin, u.pin_hash));
  if (!user) throw new HttpError(401, 'That PIN is not recognised');
  res.json(session(user));
}));

router.get('/me', authenticate, h((req, res) => {
  const s = getSettings();
  res.json({
    user: req.user,
    permissions: permissionsFor(req.user.role),
    store: { name: s.store_name, currency: s.currency, locale: s.locale },
  });
}));

router.post('/change-password', authenticate, h((req, res) => {
  requireFields(req.body, ['current_password', 'new_password']);
  const user = get('SELECT * FROM users WHERE id = ?', req.user.id);
  if (!bcrypt.compareSync(String(req.body.current_password), user.password_hash)) {
    throw new HttpError(400, 'Your current password is incorrect');
  }
  if (String(req.body.new_password).length < 6) throw new HttpError(400, 'Use at least 6 characters');
  run('UPDATE users SET password_hash = ? WHERE id = ?', bcrypt.hashSync(String(req.body.new_password), 10), user.id);
  audit(user.id, 'auth.change_password', 'user', user.id);
  res.json({ ok: true });
}));

export default router;
