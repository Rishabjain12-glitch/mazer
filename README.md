# StoreDesk – a data-driven store admin built on Mazer

This is a customised fork of [Mazer](https://github.com/zuramai/mazer), the free Bootstrap 5 admin template (MIT).
It turns Mazer's static demo dashboard into a small **retail store admin**. Every number, table row, chart and card comes from
`data.json` or from a REST API, not from hard-coded HTML.

The original Mazer readme is kept in [`README_MAZER.md`](README_MAZER.md).

**Live demo:** https://rishabjain12-glitch.github.io/mazer/ &nbsp;·&nbsp; **Repository:** https://github.com/Rishabjain12-glitch/mazer

![Dashboard](docs/screenshots/dashboard.png)

| Orders (search, filter, sort, paginate) | Order details modal |
| --- | --- |
| ![Orders](docs/screenshots/orders.png) | ![Order details](docs/screenshots/order-details.png) |

| Products (category tabs, stock levels) | Dark mode |
| --- | --- |
| ![Products](docs/screenshots/products.png) | ![Dark mode](docs/screenshots/dark-mode.png) |

---

## 1. Setup

Requirements: **Node 18+** and **Yarn 1** (the repo ships with Mazer's `yarn.lock`).

```bash
git clone <this-repo-url>
cd mazer
yarn install
yarn dev            # http://localhost:5173
```

> **Using npm instead of Yarn?** Run `npm install --legacy-peer-deps`. Upstream Mazer pins Vite 5 while
> `vite-plugin-static-copy@0.13` declares a Vite 3/4 peer dependency, so a plain `npm install` stops with `ERESOLVE`.
> Yarn only warns about it, and the build works either way.

### Running against an API instead of the JSON file

The same data can be served as a mock REST API with [json-server](https://github.com/typicode/json-server):

```bash
yarn mock-api       # serves data.json at http://localhost:3000/{store,analytics,products,customers,orders}
yarn dev
```

Then open `http://localhost:5173/index.html?source=api`.
To use another backend, add `&apiBase=https://your-server` or change `baseUrl` in
`src/assets/static/js/store/config.js`.

### Production build

```bash
yarn build          # output in dist/
npx serve dist      # or any static server; the pages use ES modules, so file:// will not work
```

### Deployment (GitHub Pages)

`.github/workflows/deploy.yml` builds the site and publishes `dist/` to GitHub Pages on every push to `main`.
It replaces Mazer's own `demo.yml`, which pushed to a `docs` branch that forks don't use.
One-time setup: **Settings → Pages → Source: GitHub Actions**. The site is then served at
`https://<username>.github.io/<repo>/`. All asset paths are relative (`base: './'` in `vite.config.js`),
so no path changes are needed.

---

## 2. What was changed

### New pages

| Page | What it shows |
| --- | --- |
| `index.html` – **Dashboard** (rewritten) | 4 KPI cards with month-over-month trend, a monthly revenue/orders chart with a toggle, a sales-by-category donut, recent orders (click a row to open it), top products, low-stock alerts and traffic sources |
| `orders.html` – **Orders** (new) | Status filter pills with counts, debounced search (order ID, customer, email, city), payment filter, column sorting, page size and pagination, and an order-details modal. Supports deep links: `orders.html?order=ORD-1080` and `orders.html?status=Pending` |
| `products.html` – **Products** (new) | Product cards with category tabs built from the data, search, sorting, a "low stock only" switch (`?stock=low`), star ratings and stock bars that turn red at the reorder level |

### New files

```
src/assets/static/data/data.json          sample data (store, analytics, products, customers, orders)
src/assets/static/js/store/config.js      data source settings, status colours, category icons
src/assets/static/js/store/api.js         fetch layer: JSON-file or REST mode, timeout, caching, errors
src/assets/static/js/store/helpers.js     formatting (Intl), HTML escaping, joining orders with products/customers
src/assets/static/js/store/ui.js          shared HTML builders: status badge, avatar, error/empty states, theme watcher
src/assets/static/js/pages/store-*.js     one script per page
src/assets/scss/pages/store.scss          styles for the three pages, including dark-mode fixes
```

### Modified Mazer files

| File | Change |
| --- | --- |
| `src/assets/scss/_variables.scss` | Added `$brand`, `$brand-accent`, `$brand-ink` tokens. `$primary`, primary tints, body background, headings, sidebar, auth and error page colours now derive from `$brand` instead of Mazer's hard-coded blue `#435ebe` |
| `src/assets/scss/themes/dark/_variables-dark.scss` | Same for dark mode (primary text, subtle backgrounds, links, list-group active colour) |
| `src/layouts/sidebar.html`, `components/_sidebar.scss` | Replaced Mazer's logo with a centred StoreDesk logo: a store-boy mascot (`images/logo/store-boy.svg`, also used as the favicon and on the dashboard's store card) with the name underneath, readable in light and dark mode |
| `src/sidebar-items.json` | New "Store" section (Dashboard, Orders, Products). Mazer's demo pages are kept under "Mazer UI Kit" |
| `src/partials/footer.html`, `vite.config.js` | Branding and page title |
| `package.json` | `mock-api` script and `json-server` dev dependency |
| `.github/workflows/deploy.yml` | GitHub Pages deployment (replaces `demo.yml`) |

---

## 3. How the data binding works

```
config.js  ──►  api.js  ──►  helpers.enrichOrders()  ──►  page script renders HTML
(json|api)      get('orders')   joins orders + products       (template literals,
                (cached,        + customers, works out          escaped values)
                 with timeout)  line totals and order totals
```

1. **Pick a source.** `config.js` reads `?source=api` from the URL. If it isn't there, the app uses `data.json`.
2. **Fetch.** `api.get(resource)` returns a promise for one of `store`, `analytics`, `products`, `customers`, `orders`.
   - In JSON mode the file is fetched **once** and each resource is one of its keys.
   - In API mode each resource is a `GET {baseUrl}/{resource}` call.
   - Requests are cached per page. Two widgets asking for `orders` cause one request. A failed request is removed
     from the cache so that **Try again** really retries.
   - `AbortController` adds an 8-second timeout. Network errors, HTTP errors and timeouts are turned into readable messages.
   - `getMany([...])` loads several resources in parallel with `Promise.all`.
3. **Shape the data.** Orders only store `productId` and `qty`, like a normalised API would. `enrichOrders()` joins them
   with products and customers and works out each line's total, the order total and the item count. It also marks whether
   the order counts as revenue (cancelled orders don't). The dashboard, the orders table and the modal all use this one
   function, so their numbers always agree.
4. **Render.** Each page script builds HTML with template literals. **Every value from the data goes through
   `escapeHtml()`**, so a product name containing `<script>` is shown as text and never runs.
5. **Re-render on state change.** The orders and products pages keep a small `state` object (filters, sort, page).
   Every control updates `state` and calls `render…()` again. Clicks on rows are handled by one delegated listener on
   `<tbody>`, so they still work after the rows are replaced.

### Where each widget's numbers come from

| Widget | Source / calculation |
| --- | --- |
| Revenue, Orders KPIs | latest month in `analytics.monthly`. The trend is the % change from the previous month |
| Open orders | count of orders with status `Pending` or `Processing` |
| Low-stock products / alerts | products where `stock <= reorderLevel` |
| Sales by category | sum of `price × qty` per category, over orders that are not cancelled |
| Top products | products sorted by `unitsSold` |
| Traffic sources | `analytics.trafficSources`, shown as a share of total visits |

### Loading, empty and error states

- **Loading:** pages start with Bootstrap `placeholder-glow` skeletons, which the real content replaces.
- **Empty:** shown when filters match nothing (with a "Clear filters" link) and when a list is empty.
- **Error:** if the data can't be loaded, the page shows the reason and a **Try again** button.
  To test it, open `index.html?source=api` without running `yarn mock-api`.

---

## 4. Theming and responsiveness

- **One-line re-skin:** change `$brand` in `_variables.scss`. Buttons, links, the active sidebar item, badges,
  progress bars and pagination all follow. Charts read `--bs-primary` at runtime, so they match too.
- **Dark mode:** Mazer's toggle is kept. A `MutationObserver` watches the `data-bs-theme` attribute and updates the
  ApexCharts text and grid colours when the theme changes. `store.scss` lightens the teal outlines and progress
  tracks so they stay readable on dark backgrounds.
- **Centred cards:** each KPI card shows its icon centred above the label, value and trend. The store card centres the mascot above the store name.
- **Layouts:**
  - Dashboard: KPI cards are 1 column on phones, 2 on tablets and 4 on large screens (`col-12 col-sm-6 col-xxl-3`).
  - Orders: on phones the date moves under the order ID, and the Items and Payment columns are hidden (`.hide-sm`), so the table stays readable.
  - Products: cards go from 1 to 4 per row.
- **Accessibility:**
  - Sortable headers set `aria-sort`, and table rows can be opened with the keyboard (Tab, then Enter).
  - Progress bars have ARIA values, and the results counters use `aria-live`.
  - Hover animations turn off when the user prefers reduced motion.

---

## 5. Data format (`data.json`)

```jsonc
{
  "store":     { "name", "currency": "INR", "locale": "en-IN", "manager": { "name", "username", "avatar" } },
  "analytics": { "year", "monthly": [{ "month", "revenue", "orders" }], "trafficSources": [{ "source", "visits" }] },
  "products":  [{ "id", "name", "sku", "category", "price", "stock", "reorderLevel", "unitsSold", "rating" }],
  "customers": [{ "id", "name", "email", "city", "avatar" | null }],
  "orders":    [{ "id", "customerId", "date": "YYYY-MM-DD", "items": [{ "productId", "qty" }], "status", "paymentMethod" }]
}
```

Currency and number formats come from `store.currency` and `store.locale` through `Intl.NumberFormat`. Change them to
`"USD"` / `"en-US"` and every amount on every page switches. Customers without an `avatar` get an initials avatar.

---

## 6. Known limitations and possible next steps

- The data is read-only. Changing an order's status would need `PATCH /orders/:id`, which json-server already supports.
- Filtering and pagination happen in the browser. That is fine for this dataset, but a large shop would move them to the API
  (`?_page=&_limit=&status=`).
- Filter state isn't written back to the URL yet, except for the deep links listed above.

## Credits

- [Mazer](https://github.com/zuramai/mazer) by Saugi (MIT). The layout, components, sidebar and dark-mode toggle come from Mazer.
- [ApexCharts](https://apexcharts.com/) for charts, [Bootstrap Icons](https://icons.getbootstrap.com/) for icons.
- Customer photos are Mazer's sample avatars. All names and orders are made-up sample data.
