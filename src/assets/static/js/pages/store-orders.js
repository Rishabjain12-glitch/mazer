import { getMany, clearCache } from '../store/api.js'
import { ORDER_STATUS } from '../store/config.js'
import { setLocale, formatCurrency, formatDate, escapeHtml, enrichOrders, debounce } from '../store/helpers.js'
import { statusBadge, avatar, renderError } from '../store/ui.js'

const $ = (selector) => document.querySelector(selector)
const params = new URLSearchParams(window.location.search)

// Everything the table shows is derived from this object + the order list.
const state = {
  orders: [],
  status: ORDER_STATUS[params.get('status')] ? params.get('status') : 'All',
  search: '',
  payment: 'All',
  sortKey: 'date',
  sortDir: 'desc',
  page: 1,
  pageSize: 10,
}

// --------------------------------------------------------- filtering
function matchesSearch(order, term) {
  if (!term) return true
  const haystack = [order.id, order.customer.name, order.customer.email, order.customer.city]
    .join(' ')
    .toLowerCase()
  return haystack.includes(term)
}

function compare(a, b, key) {
  if (key === 'total') return a.total - b.total
  if (key === 'date') return a.date.localeCompare(b.date) || a.id.localeCompare(b.id)
  return a[key].localeCompare(b[key])
}

function visibleOrders() {
  const term = state.search.trim().toLowerCase()
  const dir = state.sortDir === 'asc' ? 1 : -1

  return state.orders
    .filter((o) => state.status === 'All' || o.status === state.status)
    .filter((o) => state.payment === 'All' || o.paymentMethod === state.payment)
    .filter((o) => matchesSearch(o, term))
    .sort((a, b) => compare(a, b, state.sortKey) * dir)
}

// ----------------------------------------------------------- render
function renderStatusPills() {
  const counts = { All: state.orders.length }
  state.orders.forEach((o) => (counts[o.status] = (counts[o.status] || 0) + 1))

  $('#status-pills').innerHTML = ['All', ...Object.keys(ORDER_STATUS)]
    .map((status) => {
      const active = status === state.status
      const color = status === 'All' ? 'primary' : ORDER_STATUS[status].color
      return `<button type="button" class="btn btn-sm ${active ? `btn-${color}` : `btn-light-${color}`}"
          data-status="${status}" aria-pressed="${active}">
          ${status}<span class="count">${counts[status] || 0}</span>
        </button>`
    })
    .join('')
}

function renderTable() {
  const rows = visibleOrders()
  const pages = Math.max(1, Math.ceil(rows.length / state.pageSize))
  state.page = Math.min(state.page, pages)
  const start = (state.page - 1) * state.pageSize
  const pageRows = rows.slice(start, start + state.pageSize)
  const tbody = $('#orders-body')

  if (!pageRows.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-5">
        <i class="bi bi-search fs-3 d-block mb-2"></i>No orders match these filters.
        <button type="button" class="btn btn-link p-0 align-baseline" data-reset>Clear filters</button>
      </td></tr>`
    tbody.querySelector('[data-reset]').addEventListener('click', resetFilters)
  } else {
    tbody.innerHTML = pageRows
      .map(
        (o) => `
        <tr data-order="${escapeHtml(o.id)}" tabindex="0">
          <td>
            <div class="order-id">${escapeHtml(o.id)}</div>
            <div class="small text-muted d-md-none">${formatDate(o.date)}</div>
          </td>
          <td class="hide-sm">${formatDate(o.date)}</td>
          <td>
            <div class="d-flex align-items-center gap-2">
              ${avatar(o.customer, 'sm')}
              <div>
                <div class="fw-semibold">${escapeHtml(o.customer.name)}</div>
                <div class="small text-muted">${escapeHtml(o.customer.city)}</div>
              </div>
            </div>
          </td>
          <td class="hide-sm">${o.itemCount}</td>
          <td class="hide-sm">${escapeHtml(o.paymentMethod)}</td>
          <td class="text-end fw-semibold ${o.countsAsRevenue ? '' : 'text-decoration-line-through text-muted'}">
            ${formatCurrency(o.total)}
          </td>
          <td>${statusBadge(o.status)}</td>
        </tr>`
      )
      .join('')
  }

  $('#orders-summary').textContent = rows.length
    ? `Showing ${start + 1}–${start + pageRows.length} of ${rows.length} orders`
    : 'Showing 0 orders'

  renderPagination(pages)
  renderSortIndicators()
}

function renderPagination(pages) {
  const item = (label, page, { disabled = false, active = false, aria = '' } = {}) => `
    <li class="page-item ${disabled ? 'disabled' : ''} ${active ? 'active' : ''}">
      <button type="button" class="page-link" data-page="${page}" ${aria ? `aria-label="${aria}"` : ''}
        ${active ? 'aria-current="page"' : ''} ${disabled ? 'tabindex="-1"' : ''}>${label}</button>
    </li>`

  let html = item('<i class="bi bi-chevron-left"></i>', state.page - 1, {
    disabled: state.page === 1,
    aria: 'Previous page',
  })
  for (let p = 1; p <= pages; p++) html += item(p, p, { active: p === state.page })
  html += item('<i class="bi bi-chevron-right"></i>', state.page + 1, {
    disabled: state.page === pages,
    aria: 'Next page',
  })
  $('#orders-pagination').innerHTML = html
}

function renderSortIndicators() {
  document.querySelectorAll('th.sortable').forEach((th) => {
    const sorted = th.dataset.sort === state.sortKey
    th.classList.toggle('sorted', sorted)
    th.setAttribute('aria-sort', sorted ? (state.sortDir === 'asc' ? 'ascending' : 'descending') : 'none')
    th.querySelector('.bi').className = `bi bi-${
      sorted ? (state.sortDir === 'asc' ? 'sort-up' : 'sort-down') : 'arrow-down-up'
    }`
  })
}

// ------------------------------------------------------------ modal
let modal

function openOrder(id) {
  const order = state.orders.find((o) => o.id === id)
  if (!order) return

  $('#order-modal-title').innerHTML = `${escapeHtml(order.id)} ${statusBadge(order.status)}`
  $('#order-modal-body').innerHTML = `
    <div class="row g-3 mb-4">
      <div class="col-12 col-md-6">
        <div class="d-flex align-items-center gap-3">
          ${avatar(order.customer, 'lg')}
          <div>
            <div class="fw-bold">${escapeHtml(order.customer.name)}</div>
            <div class="small text-muted">${escapeHtml(order.customer.email)}</div>
            <div class="small text-muted"><i class="bi bi-geo-alt"></i> ${escapeHtml(order.customer.city)}</div>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-3">
        <div class="small text-muted">Placed on</div>
        <div class="fw-semibold">${formatDate(order.date)}</div>
      </div>
      <div class="col-6 col-md-3">
        <div class="small text-muted">Payment</div>
        <div class="fw-semibold">${escapeHtml(order.paymentMethod)}</div>
      </div>
    </div>
    <div class="table-responsive">
      <table class="table mb-0">
        <thead>
          <tr><th>Product</th><th class="text-center">Qty</th><th class="text-end">Price</th><th class="text-end">Amount</th></tr>
        </thead>
        <tbody>
          ${order.lines
            .map(
              (l) => `<tr>
                <td>${escapeHtml(l.name)}<div class="small text-muted">${escapeHtml(l.category)}</div></td>
                <td class="text-center">${l.qty}</td>
                <td class="text-end">${formatCurrency(l.price)}</td>
                <td class="text-end">${formatCurrency(l.lineTotal)}</td>
              </tr>`
            )
            .join('')}
        </tbody>
        <tfoot>
          <tr><th colspan="3" class="text-end">Total</th><th class="text-end">${formatCurrency(order.total)}</th></tr>
        </tfoot>
      </table>
    </div>
    ${order.countsAsRevenue ? '' : '<p class="small text-danger mt-3 mb-0">This order was cancelled and is not counted in revenue.</p>'}`

  modal.show()
}

// ----------------------------------------------------------- events
function resetFilters() {
  state.status = 'All'
  state.search = ''
  state.payment = 'All'
  state.page = 1
  $('#order-search').value = ''
  $('#payment-filter').value = 'All'
  renderStatusPills()
  renderTable()
}

function bindEvents() {
  $('#status-pills').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-status]')
    if (!btn) return
    state.status = btn.dataset.status
    state.page = 1
    renderStatusPills()
    renderTable()
  })

  $('#order-search').addEventListener(
    'input',
    debounce((e) => {
      state.search = e.target.value
      state.page = 1
      renderTable()
    }, 200)
  )

  $('#payment-filter').addEventListener('change', (e) => {
    state.payment = e.target.value
    state.page = 1
    renderTable()
  })

  $('#page-size').addEventListener('change', (e) => {
    state.pageSize = Number(e.target.value)
    state.page = 1
    renderTable()
  })

  document.querySelectorAll('th.sortable').forEach((th) => {
    th.addEventListener('click', () => {
      const key = th.dataset.sort
      state.sortDir = state.sortKey === key && state.sortDir === 'desc' ? 'asc' : 'desc'
      state.sortKey = key
      renderTable()
    })
  })

  $('#orders-pagination').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-page]')
    if (!btn || btn.parentElement.classList.contains('disabled')) return
    state.page = Number(btn.dataset.page)
    renderTable()
  })

  // One listener on the tbody handles every row, even after re-rendering.
  const tbody = $('#orders-body')
  tbody.addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-order]')
    if (row) openOrder(row.dataset.order)
  })
  tbody.addEventListener('keydown', (e) => {
    const row = e.target.closest('tr[data-order]')
    if (row && e.key === 'Enter') openOrder(row.dataset.order)
  })
}

// ------------------------------------------------------------- init
async function init() {
  $('#page-alert').innerHTML = ''
  $('#orders-section').classList.remove('d-none')

  try {
    const { store, orders, products, customers } = await getMany(['store', 'orders', 'products', 'customers'])
    setLocale(store)
    state.orders = enrichOrders(orders, products, customers)

    const methods = [...new Set(state.orders.map((o) => o.paymentMethod))].sort()
    $('#payment-filter').innerHTML =
      '<option value="All">All payments</option>' +
      methods.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join('')

    renderStatusPills()
    renderTable()

    // Deep link from the dashboard: orders.html?order=ORD-1080
    if (params.get('order')) openOrder(params.get('order'))
  } catch (error) {
    console.error(error)
    $('#orders-section').classList.add('d-none')
    renderError($('#page-alert'), error, () => {
      clearCache()
      init()
    })
  }
}

modal = new bootstrap.Modal('#order-modal')
bindEvents()
init()
