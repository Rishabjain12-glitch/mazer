import { getMany, clearCache } from '../store/api.js'
import { API_CONFIG } from '../store/config.js'
import {
  setLocale,
  formatCurrency,
  formatNumber,
  formatDate,
  escapeHtml,
  enrichOrders,
  sortByDateDesc,
  percentChange,
  isLowStock,
} from '../store/helpers.js'
import { statusBadge, avatar, renderError, renderEmpty, isDarkTheme, onThemeChange, cssVar } from '../store/ui.js'

const $ = (selector) => document.querySelector(selector)
const CATEGORY_COLORS = ['#0f766e', '#d97706', '#2563eb', '#db2777', '#7c3aed', '#65a30d']

const charts = {}

// ---------------------------------------------------------------- KPIs
function trendHtml(change) {
  if (change === null) return ''
  const up = change >= 0
  return `<span class="kpi-trend text-${up ? 'success' : 'danger'}">
      <i class="bi bi-arrow-${up ? 'up' : 'down'}-short"></i>${Math.abs(change).toFixed(1)}%
    </span> <span class="small text-muted">vs last month</span>`
}

function renderKpis({ analytics, orders, products }) {
  const monthly = analytics.monthly
  const current = monthly[monthly.length - 1]
  const openOrders = orders.filter((o) => ['Pending', 'Processing'].includes(o.status)).length
  const lowStock = products.filter(isLowStock).length

  const cards = [
    {
      label: `Revenue (${current.month})`,
      value: formatCurrency(current.revenue),
      icon: 'currency-rupee',
      color: 'primary',
      footer: trendHtml(percentChange(monthly.map((m) => m.revenue))),
    },
    {
      label: `Orders (${current.month})`,
      value: formatNumber(current.orders),
      icon: 'cart-check',
      color: 'info',
      footer: trendHtml(percentChange(monthly.map((m) => m.orders))),
    },
    {
      label: 'Open orders',
      value: formatNumber(openOrders),
      icon: 'hourglass-split',
      color: 'warning',
      footer: '<span class="small text-muted">Pending + processing</span>',
    },
    {
      label: 'Low-stock products',
      value: formatNumber(lowStock),
      icon: 'exclamation-diamond',
      color: lowStock ? 'danger' : 'success',
      footer: '<a href="products.html?stock=low" class="small">At or below reorder level</a>',
    },
  ]

  $('#kpi-row').innerHTML = cards
    .map(
      (card) => `
      <div class="col-12 col-sm-6 col-xxl-3">
        <div class="card kpi-card">
          <div class="card-body px-4 py-4">
            <div class="kpi-icon bg-light-${card.color}"><i class="bi bi-${card.icon}"></i></div>
            <div class="min-w-0">
              <p class="kpi-label">${escapeHtml(card.label)}</p>
              <p class="kpi-value">${card.value}</p>
              <div>${card.footer}</div>
            </div>
          </div>
        </div>
      </div>`
    )
    .join('')
}

// -------------------------------------------------------------- charts
function baseChartOptions() {
  return {
    chart: {
      background: 'transparent',
      foreColor: cssVar('--bs-body-color') || '#607080',
      toolbar: { show: false },
      fontFamily: 'inherit',
    },
    theme: { mode: isDarkTheme() ? 'dark' : 'light' },
    grid: { borderColor: cssVar('--bs-border-color') || '#e5e7eb' },
  }
}

function renderPerformanceChart(analytics) {
  const container = $('#chart-revenue')
  container.innerHTML = ''
  const months = analytics.monthly.map((m) => m.month)
  const series = {
    revenue: { name: 'Revenue', data: analytics.monthly.map((m) => m.revenue) },
    orders: { name: 'Orders', data: analytics.monthly.map((m) => m.orders) },
  }
  const formatters = {
    revenue: (v) => formatCurrency(v, { compact: true }),
    orders: (v) => formatNumber(Math.round(v)),
  }

  const base = baseChartOptions()
  const chart = new ApexCharts(container, {
    ...base,
    chart: { ...base.chart, type: 'area', height: 300 },
    series: [series.revenue],
    colors: [cssVar('--bs-primary') || '#0f766e'],
    dataLabels: { enabled: false },
    stroke: { curve: 'smooth', width: 3 },
    fill: { type: 'gradient', gradient: { opacityFrom: 0.35, opacityTo: 0.02 } },
    xaxis: { categories: months },
    yaxis: { labels: { formatter: formatters.revenue } },
    tooltip: { y: { formatter: formatters.revenue } },
  })
  chart.render()
  charts.performance = chart

  // Revenue / Orders toggle
  document.querySelectorAll('input[name="metric"]').forEach((input) => {
    input.addEventListener('change', () => {
      const metric = input.value
      chart.updateOptions({
        series: [series[metric]],
        yaxis: { labels: { formatter: formatters[metric] } },
        tooltip: { y: { formatter: formatters[metric] } },
      })
    })
  })
}

function renderCategoryChart(enrichedOrders) {
  const container = $('#chart-category')
  const totals = {}
  enrichedOrders
    .filter((o) => o.countsAsRevenue)
    .flatMap((o) => o.lines)
    .forEach((line) => {
      totals[line.category] = (totals[line.category] || 0) + line.lineTotal
    })

  const entries = Object.entries(totals).sort((a, b) => b[1] - a[1])
  if (!entries.length) return renderEmpty(container, 'No sales yet')

  container.innerHTML = ''
  const base = baseChartOptions()
  const chart = new ApexCharts(container, {
    ...base,
    chart: { ...base.chart, type: 'donut', height: 300 },
    series: entries.map(([, value]) => value),
    labels: entries.map(([name]) => name),
    colors: CATEGORY_COLORS,
    legend: { position: 'bottom' },
    dataLabels: { enabled: false },
    stroke: { width: 0 },
    plotOptions: {
      pie: {
        donut: {
          size: '62%',
          labels: {
            show: true,
            value: { formatter: (v) => formatCurrency(Number(v), { compact: true }) },
            total: {
              show: true,
              label: 'Total',
              formatter: (w) => formatCurrency(w.globals.seriesTotals.reduce((a, b) => a + b, 0), { compact: true }),
            },
          },
        },
      },
    },
    tooltip: { y: { formatter: (v) => formatCurrency(v) } },
  })
  chart.render()
  charts.category = chart
}

// ---------------------------------------------------------- side lists
function renderRecentOrders(enrichedOrders) {
  const tbody = $('#recent-orders')
  const latest = [...enrichedOrders].sort(sortByDateDesc).slice(0, 6)

  if (!latest.length) {
    tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted py-4">No orders yet</td></tr>'
    return
  }

  tbody.innerHTML = latest
    .map(
      (o) => `
      <tr data-order="${escapeHtml(o.id)}" tabindex="0" title="Open ${escapeHtml(o.id)}">
        <td>
          <div class="order-id">${escapeHtml(o.id)}</div>
          <div class="small text-muted">${formatDate(o.date)}</div>
        </td>
        <td>
          <div class="d-flex align-items-center gap-2">
            ${avatar(o.customer, 'sm')}
            <span class="fw-semibold">${escapeHtml(o.customer.name)}</span>
          </div>
        </td>
        <td class="text-end fw-semibold">${formatCurrency(o.total)}</td>
        <td>${statusBadge(o.status)}</td>
      </tr>`
    )
    .join('')

  // Clicking a row opens that order on the Orders page.
  const open = (row) => {
    window.location.href = `orders.html?order=${encodeURIComponent(row.dataset.order)}`
  }
  tbody.querySelectorAll('tr[data-order]').forEach((row) => {
    row.addEventListener('click', () => open(row))
    row.addEventListener('keydown', (e) => e.key === 'Enter' && open(row))
  })
}

function renderProfile(store) {
  const m = store.manager
  $('#store-profile').innerHTML = `
    <div class="d-flex align-items-center">
      ${avatar(m, 'xl')}
      <div class="ms-3">
        <h5 class="font-bold mb-1">${escapeHtml(store.name)}</h5>
        <h6 class="text-muted mb-0">${escapeHtml(m.username)}</h6>
      </div>
    </div>`
}

function renderTopProducts(products) {
  const top = [...products].sort((a, b) => b.unitsSold - a.unitsSold).slice(0, 5)
  const max = top[0]?.unitsSold || 1

  $('#top-products').innerHTML = top
    .map(
      (p) => `
      <div class="top-product py-3">
        <div class="d-flex justify-content-between gap-2">
          <span class="fw-semibold text-truncate">${escapeHtml(p.name)}</span>
          <span class="text-muted small text-nowrap">${formatNumber(p.unitsSold)} sold</span>
        </div>
        <div class="progress progress-primary mt-2" style="height:.4rem" role="progressbar"
             aria-label="${escapeHtml(p.name)} units sold" aria-valuenow="${p.unitsSold}" aria-valuemin="0" aria-valuemax="${max}">
          <div class="progress-bar" style="width:${(p.unitsSold / max) * 100}%"></div>
        </div>
      </div>`
    )
    .join('')
}

function renderLowStock(products) {
  const container = $('#low-stock')
  const low = products
    .filter(isLowStock)
    .sort((a, b) => a.stock / a.reorderLevel - b.stock / b.reorderLevel)

  if (!low.length) return renderEmpty(container, 'Everything is in stock', 'check2-circle')

  container.innerHTML = `<ul class="list-unstyled mb-0">${low
    .slice(0, 5)
    .map(
      (p) => `
      <li class="d-flex justify-content-between align-items-center py-2">
        <div class="min-w-0">
          <div class="fw-semibold text-truncate">${escapeHtml(p.name)}</div>
          <div class="small text-muted">${escapeHtml(p.sku)}</div>
        </div>
        <span class="badge bg-light-danger" title="In stock / reorder level">${p.stock} / ${p.reorderLevel}</span>
      </li>`
    )
    .join('')}</ul>`
}

function renderTraffic(analytics) {
  const sources = analytics.trafficSources || []
  const total = sources.reduce((sum, s) => sum + s.visits, 0) || 1

  $('#traffic-sources').innerHTML = sources
    .map((s) => {
      const pct = (s.visits / total) * 100
      return `
      <div class="mb-3">
        <div class="d-flex justify-content-between small mb-1">
          <span>${escapeHtml(s.source)}</span>
          <span class="text-muted">${pct.toFixed(0)}%</span>
        </div>
        <div class="progress progress-primary" style="height:.4rem" role="progressbar"
             aria-label="${escapeHtml(s.source)}" aria-valuenow="${pct.toFixed(0)}" aria-valuemin="0" aria-valuemax="100">
          <div class="progress-bar" style="width:${pct}%"></div>
        </div>
      </div>`
    })
    .join('')
}

// ----------------------------------------------------------------- init
async function loadDashboard() {
  $('#page-alert').innerHTML = ''
  $('#dashboard-content').classList.remove('d-none')
  $('#data-source').textContent =
    API_CONFIG.mode === 'api' ? `Source: API (${API_CONFIG.baseUrl})` : 'Source: data.json'

  try {
    const data = await getMany(['store', 'analytics', 'products', 'customers', 'orders'])
    setLocale(data.store)
    const enriched = enrichOrders(data.orders, data.products, data.customers)

    $('#period-label').textContent = `${data.store.name} · figures for ${data.analytics.year}`

    renderKpis(data)
    renderPerformanceChart(data.analytics)
    renderCategoryChart(enriched)
    renderRecentOrders(enriched)
    renderProfile(data.store)
    renderTopProducts(data.products)
    renderLowStock(data.products)
    renderTraffic(data.analytics)
  } catch (error) {
    console.error(error)
    $('#period-label').textContent = 'Data unavailable'
    $('#dashboard-content').classList.add('d-none')
    renderError($('#page-alert'), error, () => {
      clearCache()
      loadDashboard()
    })
  }
}

// Keep chart text/grid colours in sync with Mazer's dark-mode switch.
onThemeChange(() => {
  const base = baseChartOptions()
  Object.values(charts).forEach((chart) =>
    chart.updateOptions({ chart: base.chart, theme: base.theme, grid: base.grid })
  )
})

loadDashboard()
