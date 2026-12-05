# API reference

Codexus POS exposes a JSON REST API under `/api`. The web app uses exactly this API, so anything the app can do, your own integrations can do too.

## Authentication

Sign in to get a token, then send it on every request:

```
Authorization: Bearer YOUR_TOKEN
```

| Method | Path | Description |
|:---|:---|:---|
| POST | `/api/auth/login` | Body `{ username, password }`. Returns `{ token, user, permissions }` |
| POST | `/api/auth/pin` | Body `{ pin }`. Same response as login |
| GET | `/api/auth/me` | Current user, permissions and store basics |
| POST | `/api/auth/change-password` | Body `{ current_password, new_password }` |
| GET | `/api/health` | Health check, no token needed |

Errors return an HTTP status code and `{ "error": "Readable message" }`.

## Money and quantities

All amounts are integers in minor units (cents). `1250` means 12.50 in the store currency. Quantities may be decimals for weighed products.

## Catalog

| Method | Path | Permission | Description |
|:---|:---|:---|:---|
| GET | `/api/categories` | products.view | List categories with product counts |
| POST | `/api/categories` | products.manage | `{ name, color, icon, sort_order }` |
| PUT | `/api/categories/:id` | products.manage | Update |
| DELETE | `/api/categories/:id` | products.manage | Delete |
| GET | `/api/products` | products.view | Query: `q`, `category_id`, `low_stock=1`, `active=all` |
| GET | `/api/products/lookup/:code` | products.view | Find by barcode or SKU |
| GET | `/api/products/:id` | products.view | Product with recent stock movements and 30 day sales |
| POST | `/api/products` | products.manage | `{ name, price_cents, cost_cents, tax_rate, sku, barcode, category_id, unit, stock, low_stock, track_stock, favorite }` |
| PUT | `/api/products/:id` | products.manage | Update any field |
| DELETE | `/api/products/:id` | products.manage | Archive (soft delete) |

## Inventory

| Method | Path | Permission | Description |
|:---|:---|:---|:---|
| GET | `/api/inventory/summary` | products.view | Stock value, low and out of stock counts |
| GET | `/api/inventory/movements` | inventory.manage | Query: `product_id`, `limit` |
| POST | `/api/inventory/adjust` | inventory.manage | `{ product_id, mode: "change" or "set", quantity, reason, note }` |

## Sales

| Method | Path | Permission | Description |
|:---|:---|:---|:---|
| POST | `/api/sales` | pos.sell | Create a sale (see below) |
| GET | `/api/sales` | sales.view | Query: `q`, `from`, `to`, `status`, `method`, `customer_id`, `limit`, `offset` |
| GET | `/api/sales/:id` | sales.view | Sale with items, payments and refunds. Accepts the id or receipt number |
| POST | `/api/sales/:id/refund` | sales.refund | `{ items: [{ sale_item_id, qty }], reason, method, restock }`. Empty items refunds everything left |
| GET | `/api/held-orders` | pos.sell | Parked orders |
| POST | `/api/held-orders` | pos.sell | `{ label, payload: { items, customer_id, order_discount, note } }` |
| DELETE | `/api/held-orders/:id` | pos.sell | Remove a parked order |

### Creating a sale

```json
{
  "items": [
    { "product_id": 3, "qty": 2 },
    { "product_id": 17, "qty": 1, "discount": { "type": "percent", "value": 10 } }
  ],
  "order_discount": { "type": "amount", "value": 100 },
  "customer_id": 12,
  "payments": [
    { "method": "card", "amount_cents": 500 },
    { "method": "cash", "amount_cents": 1000 }
  ],
  "note": "Gift wrap"
}
```

Prices and tax always come from the database. The server rejects payments that do not cover the total, non cash payments that exceed it, unknown products and quantities above available stock (unless negative stock is allowed). Payment methods are `cash`, `card`, `mobile` and `points`.

## Customers, suppliers and purchasing

| Method | Path | Permission |
|:---|:---|:---|
| GET, POST | `/api/customers` | customers.view, customers.manage |
| GET, PUT | `/api/customers/:id` | customers.view, customers.manage |
| DELETE | `/api/customers/:id` | customers.delete |
| GET, POST | `/api/suppliers` | suppliers.manage |
| PUT, DELETE | `/api/suppliers/:id` | suppliers.manage |
| GET, POST | `/api/purchase-orders` | suppliers.manage |
| GET | `/api/purchase-orders/:id` | suppliers.manage |
| POST | `/api/purchase-orders/:id/receive` | suppliers.manage |
| POST | `/api/purchase-orders/:id/cancel` | suppliers.manage |

## Shifts

| Method | Path | Description |
|:---|:---|:---|
| GET | `/api/shifts/current` | Your open shift with live totals, or null |
| GET | `/api/shifts` | Shift history (all shifts for managers) |
| GET | `/api/shifts/:id` | Shift report |
| POST | `/api/shifts/open` | `{ opening_float_cents }` |
| POST | `/api/shifts/cash` | `{ type: "in" or "out", amount_cents, reason }` |
| POST | `/api/shifts/close` | `{ counted_cash_cents, notes }` |

## Reports and administration

| Method | Path | Permission | Description |
|:---|:---|:---|:---|
| GET | `/api/dashboard` | reports.view | Everything on the dashboard |
| GET | `/api/reports/sales` | reports.view | Query: `from`, `to` as dates like `2026-12-05` |
| GET | `/api/reports/export` | reports.view | CSV. Query: `type=sales` or `type=products`, `from`, `to` |
| GET | `/api/users` | users.manage | Team list |
| POST | `/api/users` | users.manage | `{ username, full_name, role, password, pin, email }` |
| PUT | `/api/users/:id` | users.manage | Update, reset password or PIN, activate or disable |
| GET | `/api/settings` | any signed in user | Store settings |
| PUT | `/api/settings` | settings.manage | Update settings |
| GET | `/api/audit` | audit.view | Audit log |
| GET | `/api/system/backup` | settings.manage | Download a database backup |
