# Architecture guide

Codexus POS is designed to be fast, dependable and easy to run anywhere, from a single laptop behind a café counter to a cloud server shared by many registers.

## Design principles

1. **One process, one database file.** Nothing extra to install, monitor or pay for. A store can be running in minutes.
2. **The server is the source of truth.** The register previews totals instantly, but the server recalculates every price, discount and tax from the database before saving.
3. **Exact money.** All amounts are integers in cents. No floating point rounding surprises.
4. **Everything is recorded.** Stock never changes without a movement record, and sensitive actions are written to the audit log.
5. **Transactions everywhere.** A sale, its items, payments, stock movements and loyalty points are saved together or not at all.

## Components

### Web app (`client/`)

* React 18 single page app built with Vite
* `lib/app-context.jsx` holds the session, settings, current shift, theme and notifications
* `lib/api.js` is a small fetch wrapper that adds the token and handles expired sessions
* `components/Charts.jsx` contains lightweight SVG charts (area, bar, donut, bar list, heatmap) with no chart library
* `components/Receipt.jsx` renders the thermal receipt used on screen and for printing
* Pages map one to one with the menu

### API server (`server/`)

* Express application created in `src/app.js` and started in `src/index.js`
* `middleware/auth.js` verifies tokens and enforces the permission matrix
* `services/sales.js` contains the sale and refund logic
* `routes/` groups endpoints by area: auth, catalog, sales, people, operations
* `db/schema.sql` defines the database and is applied automatically on start
* `seed.js` creates the first administrator and, optionally, a realistic demo store

### Shared pricing engine (`shared/pricing.js`)

`computeCart(lines, { orderDiscount, taxInclusive })` returns per line and order totals. The order discount is allocated across lines with the largest remainder method so the sum always matches to the cent. Tax is computed per line after discounts, which gives correct results when products have different tax rates.

## Data model

```
categories 1 ─── * products 1 ─── * stock_movements
                     │
                     * sale_items * ─── 1 sales 1 ─── * payments
                                          │  └────── * refunds 1 ─── * refund_items
customers 1 ─────────────────────────────┘
users 1 ─── * shifts 1 ─── * cash_movements
suppliers 1 ─── * purchase_orders 1 ─── * purchase_order_items
held_orders, settings, audit_logs
```

Sale items keep a copy of the product name, SKU, price, cost and tax rate at the time of sale, so history and profit reports stay correct even when products change later.

## Request flow for a sale

1. The cashier builds the cart. The register shows live totals using the shared pricing engine.
2. The app posts product ids, quantities, discounts, customer and payments to `POST /api/sales`.
3. The server loads each product, checks it is active and in stock, and computes totals with the same engine.
4. Payments are validated. Cash change is calculated and cash is recorded net of change, so drawer totals are exact.
5. Inside one transaction the sale, items, payments, stock movements and customer loyalty updates are written.
6. The complete sale is returned and the receipt is shown.

## Performance

* SQLite in WAL mode handles thousands of sales per minute on modest hardware
* Indexes on dates, products, customers and sales items keep reports fast
* The demo store with about 5,000 sales over 90 days loads every report instantly
* The production web app is about 100 KB of JavaScript after compression

## Testing

`npm test` runs the Node test runner against an in memory database loaded with the demo store. The tests cover pricing maths, authentication, permissions, the full sale and refund flow, loyalty points, shifts, reports and purchasing.
