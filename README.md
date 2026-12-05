<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/brand/codexus-logo-dark.png">
  <img src="assets/brand/codexus-logo-light.png" alt="Codexus Technologies" width="420">
</picture>

# Codexus POS

### The point of sale system that helps every store sell faster, know more and grow every day.

[![License: MIT](https://img.shields.io/badge/License-MIT-020181.svg)](LICENSE)
[![Node](https://img.shields.io/badge/Node.js-22%2B-00B8D9.svg)](https://nodejs.org)
[![React](https://img.shields.io/badge/React-18-2B2BE0.svg)](https://react.dev)
[![Tests](https://img.shields.io/badge/tests-14%20passing-059669.svg)](server/test)
[![Made by Codexus](https://img.shields.io/badge/made%20by-Codexus%20Technologies-00FFFF.svg)](https://github.com/CodexusTechnologies)

<img src="docs/screenshots/04-register.png" alt="Codexus POS register" width="100%">

</div>

## Table of contents

1. [Why Codexus POS](#why-codexus-pos)
2. [Highlights at a glance](#highlights-at-a-glance)
3. [Product tour with screenshots](#product-tour)
4. [Complete feature list](#complete-feature-list)
5. [Who it is for](#who-it-is-for)
6. [Why buy Codexus POS](#why-buy-codexus-pos)
7. [Quick start](#quick-start)
8. [Demo accounts](#demo-accounts)
9. [Keyboard shortcuts](#keyboard-shortcuts)
10. [Hardware](#hardware)
11. [Technology and architecture](#technology-and-architecture)
12. [Project structure](#project-structure)
13. [Security](#security)
14. [Documentation](#documentation)
15. [Roadmap](#roadmap)
16. [Licensing and support](#licensing-and-support)

## Why Codexus POS

Running a shop, café, restaurant counter or retail chain means doing a hundred things at once. Customers want to pay quickly. Owners want to know what is selling, what is running out and how much money is really being made. Staff need a system they can learn in five minutes.

**Codexus POS brings all of that together in one fast, beautiful and secure system.**

* **Checkout in seconds.** Tap a product, scan a barcode or type a few letters. Take cash, card, mobile wallet or loyalty points, or split the bill across all of them.
* **See your business live.** Revenue, orders, average ticket, profit and best sellers update with every sale, compared with yesterday and the previous 30 days.
* **Never run out.** Every sale, refund, delivery and stock count is tracked. Low stock alerts tell you exactly what to reorder, and purchase orders refill the shelves with one click.
* **Bring customers back.** A built in loyalty program rewards regulars automatically, and every customer has a profile with their full purchase history.
* **Stay in control.** Roles, PIN login, shift and cash drawer reconciliation and a full audit log mean you always know who did what and when.
* **Own your data.** Codexus POS runs on your own computer or server. No monthly fees per register, no data locked inside someone else's cloud, and one click backups.

## Highlights at a glance

| | | |
|:---|:---|:---|
| ⚡ **Lightning checkout** with barcode scanning, quick keys, favorites and keyboard shortcuts | 💳 **Split payments** across cash, card, mobile wallet and loyalty points with automatic change | 🧾 **Beautiful receipts** for 58mm and 80mm thermal printers or A4 |
| 📊 **Live dashboard** with revenue trends, hourly sales, payment mix and top products | 📦 **Inventory control** with stock movements, valuation, counts and low stock alerts | 🚚 **Purchasing** with suppliers, purchase orders and one click receiving |
| 👥 **Customer profiles** with tiers, loyalty points and purchase history | ⏱️ **Shifts and cash drawer** with float, cash in and out and variance tracking | ↩️ **Refunds** for full or partial sales with automatic restocking |
| 🔐 **Role based access** for admins, managers and cashiers plus quick PIN login | 📈 **Deep reports** for profit, margin, tax, team performance and busiest hours | 🌙 **Light and dark themes** that look great all day and all night |
| ⏸️ **Park and recall orders** so a queue never waits | 🧮 **Precise money maths** in whole cents, with tax inclusive or exclusive pricing | 💾 **One click backups** and CSV exports for your accountant |

## Product tour

### Sign in your way

Staff sign in with a username and password, or tap a 4 to 6 digit PIN on a large keypad for lightning fast shift changes at a busy counter.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/01-login.png" alt="Login"></td>
<td width="50%"><img src="docs/screenshots/02-login-pin.png" alt="PIN login"></td>
</tr>
</table>

### The register

The heart of Codexus POS. Products appear as colourful tiles grouped by category, with live stock levels on every tile so cashiers never sell something that is not on the shelf. Search by name, SKU or barcode, or simply scan. Attach a customer to award loyalty points, edit quantities and discounts on any line, add notes, and park an order to serve the next person in the queue.

<img src="docs/screenshots/04-register.png" alt="Register">

Filter by category in a single tap:

<img src="docs/screenshots/04b-register-category.png" alt="Register with category filter">

### Fast, flexible payments

A large keypad, quick cash buttons and big payment method buttons make taking money effortless. Combine methods to split a bill, and the change due is shown in huge numbers so mistakes do not happen.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/05-payment.png" alt="Cash payment with change"></td>
<td width="50%"><img src="docs/screenshots/05b-split-payment.png" alt="Split payment"></td>
</tr>
</table>

### Sale complete and receipt

The moment a sale is finished the cashier sees the change to give, the loyalty points the customer earned and a print ready receipt with your logo, tax number and custom messages.

<img src="docs/screenshots/06-sale-complete.png" alt="Sale complete">

### Dashboard

Owners and managers get a live picture of the business: today against the same time yesterday, the last 30 days, sales by hour compared with your four week average, payment mix, best selling products, category share, low stock and the latest sales.

<img src="docs/screenshots/03-dashboard.png" alt="Dashboard">

<details>
<summary><b>See the full dashboard</b></summary>
<img src="docs/screenshots/03b-dashboard-full.png" alt="Full dashboard">
</details>

### Sales history and refunds

Every receipt is searchable by number, customer or phone and filterable by date, status and payment method. Open any sale to reprint the receipt or refund some or all of its items, with stock returned automatically.

<table>
<tr>
<td width="58%"><img src="docs/screenshots/07-sales.png" alt="Sales history"></td>
<td width="42%"><img src="docs/screenshots/08-sale-detail.png" alt="Sale detail"></td>
</tr>
</table>

### Products and categories

Manage your whole catalog with prices, costs, live margin, tax rates, barcodes, units (pieces, kilograms, litres, packs and more), favorites and low stock alert levels.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/09-products.png" alt="Products"></td>
<td width="50%"><img src="docs/screenshots/10-product-edit.png" alt="Edit product"></td>
</tr>
</table>

### Inventory

See the value of your stock at cost and at retail, find low and out of stock items instantly, adjust stock with a reason, run stock counts and review every single movement.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/11-inventory.png" alt="Inventory"></td>
<td width="50%"><img src="docs/screenshots/12-stock-movements.png" alt="Stock movements"></td>
</tr>
</table>

### Customers and loyalty

Know your regulars. Customers are grouped into Member, Silver, Gold and Platinum tiers based on lifetime spend, earn points on every purchase and can pay with them at checkout.

<table>
<tr>
<td width="58%"><img src="docs/screenshots/13-customers.png" alt="Customers"></td>
<td width="42%"><img src="docs/screenshots/14-customer-profile.png" alt="Customer profile"></td>
</tr>
</table>

### Purchasing

Keep a list of suppliers, create purchase orders in seconds (one click fills the order with every low stock item) and receive deliveries to update stock and cost prices automatically.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/15-purchasing.png" alt="Purchasing"></td>
<td width="50%"><img src="docs/screenshots/16-purchase-order.png" alt="Purchase order"></td>
</tr>
</table>

### Reports

Choose any date range and see total sales, gross profit and margin, average ticket, discounts, tax collected, refunds, daily trends, categories, payment methods, best sellers with profit, team performance, a tax summary and a heatmap of your busiest days and hours. Export sales and product reports to CSV for your accountant.

<img src="docs/screenshots/17-reports.png" alt="Reports">

<details>
<summary><b>See the full reports page</b></summary>
<img src="docs/screenshots/17b-reports-full.png" alt="Full reports">
</details>

### Shifts and cash drawer

Cashiers open a shift with a float, record cash taken in or out, and close with a counted total. Codexus POS calculates exactly what should be in the drawer and shows any variance, so cash differences are caught the same day.

<img src="docs/screenshots/18-shifts.png" alt="Shifts">

### Team and permissions

Give every person their own account and PIN with the right level of access.

<img src="docs/screenshots/19-team.png" alt="Team">

### Settings

Set your store details, currency, number format, tax rules, receipt messages (with a live receipt preview), loyalty program, operating rules, backups and the audit log.

<img src="docs/screenshots/20-settings-receipt.png" alt="Settings">

### Dark mode

Built for long shifts and evening trading.

<table>
<tr>
<td width="50%"><img src="docs/screenshots/21-dark-dashboard.png" alt="Dark dashboard"></td>
<td width="50%"><img src="docs/screenshots/22-dark-register.png" alt="Dark register"></td>
</tr>
</table>

### Works on any screen

Desktop, laptop, tablet and phone. Owners can check today's numbers from anywhere.

<img src="docs/screenshots/23-mobile-dashboard.png" alt="Mobile" width="300">

## Complete feature list

### Selling
* Product grid with category colours, icons, live stock and in cart counters
* Search by name, SKU or barcode, with USB and Bluetooth barcode scanner support
* Favorites tab for your fastest sellers
* Quantity steppers and decimal quantities for weighed items (for example 1.25 kg)
* Line discounts and whole order discounts, by percentage or fixed amount
* Order notes
* Park (hold) any number of orders and recall them later from any register
* Attach existing customers or create a new one without leaving the register
* Payments by cash, card, mobile wallet and loyalty points, in any combination
* Quick cash buttons and an on screen keypad, with change calculated automatically
* Thermal style receipt with your logo, ready to print
* Cart is saved automatically, so a refreshed browser never loses a sale
* Stock protection that prevents overselling (can be switched off)

### Pricing and tax
* All money is stored and calculated in whole cents, so totals are always exact
* The same pricing engine runs on the register and on the server, so the screen and the saved sale always match
* Order discounts are spread across lines fairly, to the last cent
* Product level tax rates, with tax exclusive or tax inclusive pricing
* Over 10 currencies and regional number formats

### Inventory
* Track stock per product or mark items as not tracked (services, for example)
* Every change is recorded: opening stock, sale, refund, purchase, adjustment, damage and stock count
* Stock value at cost and retail, low stock and out of stock counts
* Adjust, write off or count stock with notes

### Purchasing
* Supplier directory with contacts and purchase totals
* Purchase orders with automatic numbering
* One click "fill with low stock items"
* Receiving updates stock and cost prices automatically

### Customers
* Profiles with phone, email, address and notes
* Automatic loyalty points with configurable earn rate and point value
* Tiers based on lifetime spend
* Visit count, lifetime spend, favourite products and full purchase history

### Sales and refunds
* Searchable, filterable, paginated sales history
* Full and partial refunds by item, to any payment method, with optional restocking
* Refund history on every receipt

### Shifts and cash management
* Open shift with float, cash in and cash out with reasons
* Expected cash calculated from float, cash sales, cash refunds and movements
* Close with counted cash and instant variance
* Shift history with a printable shift report

### Reporting and analytics
* Live dashboard comparing today with the same time yesterday
* 30 day revenue trend and month over month growth
* Sales by hour against your four week average
* Payment mix, category share, top products, low stock and latest sales
* Reports for any date range: total sales, gross sales, discounts, tax, refunds, cost, gross profit and margin
* Category, product, cashier, payment method and tax rate breakdowns
* Weekday by hour heatmap for staff planning
* CSV export of sales and product performance

### Administration
* Three roles: Administrator, Manager and Cashier, with a clear permission matrix
* Username and password login plus unique quick PINs
* Activate or disable team members, reset passwords and PINs
* Full audit log of logins, sales, refunds, price changes, stock adjustments and settings changes
* One click database backup
* Store profile, receipt header and footer, currency, locale, tax and operating rules

### Experience
* Clean, modern interface built around the Codexus brand
* Light and dark themes
* Collapsible sidebar for more selling space
* Responsive layout for desktop, tablet and phone
* Installable as an app on desktop and mobile (web app manifest included)
* Keyboard shortcuts for power users

## Who it is for

* **Cafés, bakeries and quick service restaurants** that need speed at the counter and parked orders for tables
* **Grocery stores and mini markets** that sell by weight, scan barcodes and track thousands of items
* **Fashion, electronics, pharmacy and gift shops** that care about margin, suppliers and stock value
* **Salons, services and pop up stores** that need simple, reliable checkout and customer loyalty
* **Multi store owners** who want consistent tools, clear permissions and reliable reporting

## Why buy Codexus POS

| What matters to your business | Codexus POS |
|:---|:---|
| Monthly fee per register | None. You own your installation |
| Where your data lives | On your own computer or server, with one click backups |
| Time to train a new cashier | Minutes. Big buttons, clear screens and a PIN login |
| Know your real profit | Built in, using cost prices captured on every sale |
| Inventory, purchasing and loyalty | Included, not paid add ons |
| Works on the hardware you already have | Any modern browser on Windows, macOS, Linux, tablets and phones |
| Installation | One command with Node.js or Docker |
| Customisation | Clean, documented, open source code your team can extend |
| Brand presence | Your logo and messages on every receipt |

Codexus Technologies builds this product with one ambition: to make Codexus POS the most loved and the most used point of sale system in the world. Every screen is designed to save your team time and every report is designed to help you make better decisions.

## Quick start

### Option 1: Node.js

You need [Node.js 22.5 or newer](https://nodejs.org).

```bash
git clone https://github.com/CodexusTechnologies/POS-System.git
cd POS-System
npm install
npm run build
npm start
```

Open **http://localhost:4000** and sign in with `admin` / `admin123`.

The first start creates the database and loads a demo store with 62 products, 40 customers, 5 suppliers and 90 days of realistic sales so you can explore every feature straight away. To start with an empty store instead, set `SEED_DEMO=false` before the first start.

### Option 2: Docker

```bash
git clone https://github.com/CodexusTechnologies/POS-System.git
cd POS-System
JWT_SECRET=your_long_random_secret docker compose up -d
```

Your data is stored in the `pos-data` volume and survives upgrades.

### Development mode

```bash
npm install
npm run dev
```

The API runs on port 4000 and the web app with hot reload on **http://localhost:5173**.

### Useful commands

| Command | What it does |
|:---|:---|
| `npm run dev` | Start API and web app in development mode |
| `npm run build` | Build the web app for production |
| `npm start` | Start the production server |
| `npm run seed` | Reset the database and reload the demo store |
| `npm test` | Run the automated API and pricing tests |
| `npm run screenshots` | Recreate the screenshots in this README |

See the [installation guide](docs/INSTALLATION.md) for production deployment, HTTPS, backups and upgrades.

## Demo accounts

| Role | Username | Password | PIN |
|:---|:---|:---|:---|
| Administrator | `admin` | `admin123` | `1111` |
| Manager | `manager` | `manager123` | `2222` |
| Cashier | `cashier` | `cashier123` | `3333` |
| Cashier | `kasun` | `cashier123` | `4444` |

**Change these passwords before going live.**

## Keyboard shortcuts

| Key | Action |
|:---|:---|
| `F2` | Jump to product search or scan |
| `Enter` in search | Add the scanned or matching product |
| `F8` | Park (hold) the current order |
| `F9` | Take payment |
| `Enter` in payment | Complete the sale once it is fully paid |
| `Esc` | Close any window |

## Hardware

* **Barcode scanners:** any USB or Bluetooth scanner that works as a keyboard. Scan into the search box and the product is added instantly.
* **Receipt printers:** 58mm and 80mm thermal printers and normal A4 printers through the browser print dialog. The receipt layout is optimised for thermal paper.
* **Cash drawers:** drawers that open from the receipt printer can be configured in the printer driver.
* **Devices:** Windows, macOS and Linux computers, iPad and Android tablets, touch screen terminals and phones. Codexus POS is touch friendly and can be installed as an app from the browser.

## Technology and architecture

| Layer | Technology |
|:---|:---|
| Web app | React 18, React Router, Vite, Lucide icons, Inter typeface, hand built SVG charts |
| API | Node.js 22, Express, JSON Web Tokens, bcrypt, Helmet, rate limiting, compression |
| Database | SQLite through the built in `node:sqlite` module (no native build tools required), WAL mode |
| Shared | One pricing engine used by both the register and the server |
| Quality | Node test runner with API and pricing tests, GitHub Actions CI |
| Deployment | Single process serving API and web app, Docker image and Compose file |

```
 Browser (React app)                         Server (Node.js)
 ┌───────────────────────────┐   HTTPS   ┌──────────────────────────────┐
 │ Register, Dashboard,      │  JSON API │ Express routes               │
 │ Inventory, Reports ...    │ ────────▶ │ Auth and permission checks   │
 │                           │           │ Sales service (transactions) │
 │ shared/pricing.js  ◀──────┼── same ───┼▶ shared/pricing.js           │
 └───────────────────────────┘   code    │ SQLite database (WAL)        │
                                         └──────────────────────────────┘
```

Read more in the [architecture guide](docs/ARCHITECTURE.md).

## Project structure

```
POS-System/
├── assets/brand/          Codexus logos for light and dark backgrounds, icon and banner
├── client/                React web app
│   ├── public/            Favicons, app icons, logos and web app manifest
│   └── src/
│       ├── components/    Layout, charts, receipt and UI kit
│       ├── lib/           API client, formatting and app state
│       └── pages/         Register, Dashboard, Sales, Products, Inventory,
│                          Customers, Purchasing, Reports, Shifts, Team, Settings
├── server/                Node.js API
│   ├── src/
│   │   ├── db/            Schema and database helpers
│   │   ├── middleware/    Authentication, permissions and errors
│   │   ├── routes/        REST endpoints
│   │   ├── services/      Sales and refund logic
│   │   └── seed.js        Starter and demo data
│   └── test/              Automated tests
├── shared/                Pricing engine shared by client and server
├── docs/                  Guides and screenshots
├── scripts/               Development and screenshot tools
├── Dockerfile
└── docker-compose.yml
```

## Security

* Passwords and PINs are hashed with bcrypt and never stored in plain text
* Signed, expiring session tokens
* Every API route checks the user's role before doing anything
* Prices and totals are always recalculated on the server, so a modified browser cannot change what a customer pays
* Every sale, refund and stock change runs inside a database transaction
* Rate limited sign in to slow down password guessing
* Secure HTTP headers through Helmet
* Full audit log of sensitive actions

See [SECURITY.md](SECURITY.md) to report a vulnerability.

## Documentation

* [Installation and deployment guide](docs/INSTALLATION.md)
* [User guide](docs/USER_GUIDE.md)
* [API reference](docs/API.md)
* [Architecture guide](docs/ARCHITECTURE.md)
* [Contributing](CONTRIBUTING.md)
* [Changelog](CHANGELOG.md)

## Roadmap

* Offline mode with automatic sync when the connection returns
* Multiple stores and stock transfers between locations
* Product variants (size, colour) and modifiers (extra shot, no sugar)
* Gift cards and store credit
* Card terminal integrations
* Email and SMS receipts
* Kitchen display screen for restaurants
* Accounting exports for popular bookkeeping tools
* More languages

Have an idea? [Open a feature request](https://github.com/CodexusTechnologies/POS-System/issues/new?template=feature_request.md).

## Licensing and support

Codexus POS is released under the [MIT License](LICENSE).

For commercial licensing, installation, customisation, training and priority support, contact **Codexus Technologies**.

<div align="center">
<br>
<img src="assets/brand/codexus-icon.png" width="64" alt="Codexus">
<br>
<b>Codexus Technologies</b><br>
Building the future of retail, one sale at a time.
</div>
