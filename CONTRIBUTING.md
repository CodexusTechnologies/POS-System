# Contributing to Codexus POS

Thank you for helping make Codexus POS better.

## Getting started

```bash
git clone https://github.com/CodexusTechnologies/POS-System.git
cd POS-System
npm install
npm run dev
```

## Guidelines

* Keep money in integer cents and use `shared/pricing.js` for any total
* Every route must check a permission with `can()`
* Any stock change must go through `moveStock()` so it is recorded
* Wrap multi step database changes in `tx()`
* Add or update tests in `server/test` and run `npm test` before opening a pull request
* Keep the interface consistent with the existing components in `client/src/components/ui.jsx`
* Write user facing text in plain, friendly language

## Pull requests

1. Create a branch from `main`
2. Make your change with tests
3. Run `npm test` and `npm run build`
4. Open a pull request describing what changed and why, with screenshots for interface changes
