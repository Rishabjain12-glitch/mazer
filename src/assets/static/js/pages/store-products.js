import { getMany, clearCache } from '../store/api.js'
import { CATEGORY_ICONS } from '../store/config.js'
import { setLocale, formatCurrency, formatNumber, escapeHtml, debounce, isLowStock } from '../store/helpers.js'
import { renderError, renderEmpty } from '../store/ui.js'

const $ = (selector) => document.querySelector(selector)
const params = new URLSearchParams(window.location.search)

const state = {
  products: [],
  category: 'All',
  search: '',
  sort: 'unitsSold',
  lowOnly: params.get('stock') === 'low',
}

const SORTERS = {
  unitsSold: (a, b) => b.unitsSold - a.unitsSold,
  priceAsc: (a, b) => a.price - b.price,
  priceDesc: (a, b) => b.price - a.price,
  stock: (a, b) => a.stock / a.reorderLevel - b.stock / b.reorderLevel,
  rating: (a, b) => b.rating - a.rating,
}

function stars(rating) {
  const full = Math.floor(rating)
  const half = rating - full >= 0.5
  return (
    '<i class="bi bi-star-fill"></i>'.repeat(full) +
    (half ? '<i class="bi bi-star-half"></i>' : '') +
    '<i class="bi bi-star"></i>'.repeat(5 - full - (half ? 1 : 0))
  )
}

function productCard(p) {
  const low = isLowStock(p)
  // Bar is full at 3x the reorder level, so "healthy" stock looks healthy.
  const fill = Math.min(100, (p.stock / (p.reorderLevel * 3)) * 100)
  const icon = CATEGORY_ICONS[p.category] || 'box'

  return `
    <div class="col-12 col-sm-6 col-xl-4 col-xxl-3">
      <div class="card product-card">
        <div class="card-body d-flex flex-column">
          <div class="product-thumb bg-light-primary mb-3"><i class="bi bi-${icon}"></i></div>
          <div class="d-flex justify-content-between align-items-start gap-2">
            <h6 class="mb-1">${escapeHtml(p.name)}</h6>
            ${low ? '<span class="badge bg-light-danger text-nowrap">Low stock</span>' : ''}
          </div>
          <div class="small text-muted mb-2">${escapeHtml(p.category)} · ${escapeHtml(p.sku)}</div>
          <div class="rating mb-3" aria-label="Rated ${p.rating} out of 5">${stars(p.rating)}
            <span class="text-muted ms-1">${p.rating.toFixed(1)}</span></div>

          <div class="mt-auto">
            <div class="d-flex justify-content-between align-items-end mb-2">
              <span class="fs-5 fw-bold">${formatCurrency(p.price)}</span>
              <span class="small text-muted">${formatNumber(p.unitsSold)} sold</span>
            </div>
            <div class="d-flex justify-content-between small mb-1">
              <span>Stock</span>
              <span class="${low ? 'text-danger fw-semibold' : 'text-muted'}">${p.stock} units (reorder at ${p.reorderLevel})</span>
            </div>
            <div class="progress progress-${low ? 'danger' : 'success'}" role="progressbar"
                 aria-label="Stock level" aria-valuenow="${p.stock}" aria-valuemin="0" aria-valuemax="${p.reorderLevel * 3}">
              <div class="progress-bar" style="width:${fill}%"></div>
            </div>
          </div>
        </div>
      </div>
    </div>`
}

function renderTabs() {
  const counts = state.products.reduce((acc, p) => {
    acc[p.category] = (acc[p.category] || 0) + 1
    return acc
  }, {})
  const categories = ['All', ...Object.keys(counts).sort()]

  $('#category-tabs').innerHTML = categories
    .map(
      (c) => `<li class="nav-item" role="presentation">
        <button class="nav-link ${c === state.category ? 'active' : ''}" type="button" data-category="${escapeHtml(c)}">
          ${escapeHtml(c)} <span class="badge bg-light-secondary ms-1">${c === 'All' ? state.products.length : counts[c]}</span>
        </button>
      </li>`
    )
    .join('')
}

function renderGrid() {
  const term = state.search.trim().toLowerCase()
  const list = state.products
    .filter((p) => state.category === 'All' || p.category === state.category)
    .filter((p) => !state.lowOnly || isLowStock(p))
    .filter((p) => !term || `${p.name} ${p.sku}`.toLowerCase().includes(term))
    .sort(SORTERS[state.sort])

  $('#products-summary').textContent = `${list.length} of ${state.products.length} products`

  const grid = $('#product-grid')
  if (!list.length) {
    grid.innerHTML = '<div class="col-12"><div class="card"><div class="card-body" id="empty-products"></div></div></div>'
    renderEmpty($('#empty-products'), 'No products match these filters.', 'search')
    return
  }
  grid.innerHTML = list.map(productCard).join('')
}

function bindEvents() {
  $('#category-tabs').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-category]')
    if (!btn) return
    state.category = btn.dataset.category
    renderTabs()
    renderGrid()
  })
  $('#product-search').addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value
      renderGrid()
    }, 200)
  )
  $('#product-sort').addEventListener('change', (e) => {
    state.sort = e.target.value
    renderGrid()
  })
  $('#low-stock-only').addEventListener('change', (e) => {
    state.lowOnly = e.target.checked
    renderGrid()
  })
}

async function init() {
  $('#page-alert').innerHTML = ''
  $('#products-section').classList.remove('d-none')
  $('#low-stock-only').checked = state.lowOnly

  try {
    const { store, products } = await getMany(['store', 'products'])
    setLocale(store)
    state.products = products
    renderTabs()
    renderGrid()
  } catch (error) {
    console.error(error)
    $('#products-section').classList.add('d-none')
    renderError($('#page-alert'), error, () => {
      clearCache()
      init()
    })
  }
}

bindEvents()
init()
