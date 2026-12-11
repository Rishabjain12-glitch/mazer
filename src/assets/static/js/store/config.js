/**
 * Where the dashboard gets its data from.
 *
 * mode "json" -> reads the bundled sample file (default, works with no backend)
 * mode "api"  -> calls REST endpoints under baseUrl:
 *                  GET {baseUrl}/store
 *                  GET {baseUrl}/analytics
 *                  GET {baseUrl}/products
 *                  GET {baseUrl}/customers
 *                  GET {baseUrl}/orders
 *
 * The mode can also be switched without editing code by adding
 * ?source=api to the page URL (handy for demos).
 */
const params = new URLSearchParams(window.location.search)

export const API_CONFIG = {
  mode: params.get('source') === 'api' ? 'api' : 'json',
  jsonUrl: 'assets/static/data/data.json',
  baseUrl: params.get('apiBase') || 'http://localhost:3000',
  timeoutMs: 8000,
}

// Order statuses -> Bootstrap colour + icon. Kept in one place so the
// dashboard, orders page and modal always agree.
export const ORDER_STATUS = {
  Pending: { color: 'warning', icon: 'hourglass-split' },
  Processing: { color: 'info', icon: 'gear' },
  Shipped: { color: 'primary', icon: 'truck' },
  Delivered: { color: 'success', icon: 'check2-circle' },
  Cancelled: { color: 'danger', icon: 'x-circle' },
}

// Statuses that should not count towards revenue.
export const NON_REVENUE_STATUSES = ['Cancelled']

export const CATEGORY_ICONS = {
  Electronics: 'cpu',
  Fashion: 'bag',
  'Home & Kitchen': 'house-door',
  Stationery: 'pencil',
  Sports: 'bicycle',
}
