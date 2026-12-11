import { NON_REVENUE_STATUSES } from './config.js'

let locale = 'en-IN'
let currency = 'INR'

/** Called once the store settings are loaded so all formatting follows them. */
export function setLocale(store = {}) {
  locale = store.locale || locale
  currency = store.currency || currency
}

export const formatCurrency = (value, { compact = false } = {}) =>
  new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: compact ? 1 : 0,
    notation: compact ? 'compact' : 'standard',
  }).format(value)

export const formatNumber = (value) => new Intl.NumberFormat(locale).format(value)

export const formatDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(locale, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })

/** Data coming from a JSON file or API is never inserted as raw HTML. */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

export const indexById = (list) => new Map(list.map((item) => [item.id, item]))

export function debounce(fn, wait = 250) {
  let t
  return (...args) => {
    clearTimeout(t)
    t = setTimeout(() => fn(...args), wait)
  }
}

export const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('')

/**
 * Orders in the data only store productId + qty. This joins them with the
 * product and customer lists and works out totals, so every page uses the
 * same numbers.
 */
export function enrichOrders(orders, products, customers) {
  const productMap = indexById(products)
  const customerMap = indexById(customers)

  return orders.map((order) => {
    const lines = order.items.map(({ productId, qty }) => {
      const product = productMap.get(productId)
      const price = product ? product.price : 0
      return {
        productId,
        qty,
        name: product ? product.name : `Unknown product (${productId})`,
        category: product ? product.category : 'Other',
        price,
        lineTotal: price * qty,
      }
    })
    const total = lines.reduce((sum, line) => sum + line.lineTotal, 0)

    return {
      ...order,
      customer: customerMap.get(order.customerId) || { name: 'Guest', email: '', city: '-' },
      lines,
      itemCount: lines.reduce((n, line) => n + line.qty, 0),
      total,
      countsAsRevenue: !NON_REVENUE_STATUSES.includes(order.status),
    }
  })
}

export const sortByDateDesc = (a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id)

/** % change between the last two values of a series, e.g. this month vs last. */
export function percentChange(series) {
  if (series.length < 2) return null
  const [prev, curr] = series.slice(-2)
  if (!prev) return null
  return ((curr - prev) / prev) * 100
}

export const isLowStock = (product) => product.stock <= product.reorderLevel
