import { ORDER_STATUS } from './config.js'
import { escapeHtml, initials } from './helpers.js'

export function statusBadge(status) {
  const meta = ORDER_STATUS[status] || { color: 'secondary', icon: 'question-circle' }
  return `<span class="badge bg-light-${meta.color} status-badge">
      <i class="bi bi-${meta.icon}"></i> ${escapeHtml(status)}
    </span>`
}

/** Face image when the customer has one, coloured initials when not. */
export function avatar(person, size = 'md') {
  if (person.avatar) {
    return `<div class="avatar avatar-${size}">
        <img src="assets/static/images/${escapeHtml(person.avatar)}" alt="${escapeHtml(person.name)}">
      </div>`
  }
  return `<div class="avatar avatar-${size} bg-light-primary">
      <span class="avatar-content text-primary fw-bold">${escapeHtml(initials(person.name))}</span>
    </div>`
}

export function renderError(container, error, onRetry) {
  container.innerHTML = `
    <div class="alert alert-light-danger d-flex flex-column flex-sm-row align-items-sm-center gap-3 mb-0" role="alert">
      <div class="flex-grow-1">
        <h6 class="alert-heading mb-1"><i class="bi bi-exclamation-triangle"></i> Couldn't load data</h6>
        <p class="mb-0 small">${escapeHtml(error.message)}</p>
      </div>
      ${onRetry ? '<button type="button" class="btn btn-sm btn-danger" data-retry>Try again</button>' : ''}
    </div>`
  container.querySelector('[data-retry]')?.addEventListener('click', onRetry)
}

export function renderEmpty(container, message, icon = 'inbox') {
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <i class="bi bi-${icon} fs-1 d-block mb-2"></i>
      ${escapeHtml(message)}
    </div>`
}

export const isDarkTheme = () => document.documentElement.getAttribute('data-bs-theme') === 'dark'

/** Re-run a callback whenever Mazer's light/dark toggle changes the theme. */
export function onThemeChange(callback) {
  new MutationObserver(() => callback(isDarkTheme())).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-bs-theme'],
  })
}

/** Read a CSS variable so charts use the same colours as the SCSS theme. */
export const cssVar = (name) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim()
