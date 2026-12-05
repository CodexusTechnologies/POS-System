import jwt from 'jsonwebtoken';
import { config } from '../config.js';
import { get } from '../db/index.js';
import { HttpError } from './errors.js';

/**
 * Permission matrix. Admins can do everything, managers run the store,
 * cashiers sell and look things up.
 */
export const PERMISSIONS = {
  'pos.sell': ['admin', 'manager', 'cashier'],
  'sales.view': ['admin', 'manager', 'cashier'],
  'sales.refund': ['admin', 'manager'],
  'products.view': ['admin', 'manager', 'cashier'],
  'products.manage': ['admin', 'manager'],
  'inventory.manage': ['admin', 'manager'],
  'customers.view': ['admin', 'manager', 'cashier'],
  'customers.manage': ['admin', 'manager', 'cashier'],
  'customers.delete': ['admin', 'manager'],
  'suppliers.manage': ['admin', 'manager'],
  'reports.view': ['admin', 'manager'],
  'shifts.manage': ['admin', 'manager', 'cashier'],
  'shifts.view_all': ['admin', 'manager'],
  'users.manage': ['admin'],
  'settings.manage': ['admin'],
  'audit.view': ['admin'],
};

export function permissionsFor(role) {
  return Object.entries(PERMISSIONS)
    .filter(([, roles]) => roles.includes(role))
    .map(([p]) => p);
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

export function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new HttpError(401, 'Authentication required'));
  try {
    const payload = jwt.verify(token, config.jwtSecret);
    const user = get('SELECT id, username, full_name, role, active FROM users WHERE id = ?', payload.sub);
    if (!user || !user.active) throw new Error('inactive');
    req.user = user;
    next();
  } catch {
    next(new HttpError(401, 'Your session has expired. Please sign in again.'));
  }
}

export const can = (permission) => (req, _res, next) => {
  const roles = PERMISSIONS[permission] || [];
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new HttpError(403, 'You do not have permission to do that'));
  }
  next();
};
