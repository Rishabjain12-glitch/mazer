import { API_CONFIG } from './config.js'

const RESOURCES = ['store', 'analytics', 'products', 'customers', 'orders']

// One in-flight / finished request per resource, so two widgets asking
// for "orders" on the same page only cause one network call.
const cache = new Map()

class ApiError extends Error {
  constructor(message, { status, url } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.url = url
  }
}

async function fetchJSON(url) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), API_CONFIG.timeoutMs)

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    })
    if (!res.ok) {
      throw new ApiError(`Request failed (${res.status} ${res.statusText})`, {
        status: res.status,
        url,
      })
    }
    return await res.json()
  } catch (err) {
    if (err.name === 'AbortError') {
      throw new ApiError(`Request timed out after ${API_CONFIG.timeoutMs / 1000}s`, { url })
    }
    if (err instanceof ApiError) throw err
    // fetch() itself throws TypeError when the server can't be reached
    throw new ApiError(`Could not reach ${url}. Is the server running?`, { url })
  } finally {
    clearTimeout(timer)
  }
}

// In json mode the whole file is loaded once and each "endpoint" is just a key.
function loadFromJsonFile(resource) {
  if (!cache.has('__file')) {
    cache.set('__file', fetchJSON(API_CONFIG.jsonUrl))
  }
  return cache.get('__file').then((data) => {
    if (!(resource in data)) {
      throw new ApiError(`"${resource}" is missing from ${API_CONFIG.jsonUrl}`)
    }
    return data[resource]
  })
}

function loadFromApi(resource) {
  const base = API_CONFIG.baseUrl.replace(/\/$/, '')
  return fetchJSON(`${base}/${resource}`)
}

export function get(resource) {
  if (!RESOURCES.includes(resource)) {
    return Promise.reject(new ApiError(`Unknown resource "${resource}"`))
  }
  if (!cache.has(resource)) {
    const request = API_CONFIG.mode === 'api' ? loadFromApi(resource) : loadFromJsonFile(resource)
    // If it fails, forget it so a "Retry" button can try again.
    request.catch(() => {
      cache.delete(resource)
      cache.delete('__file')
    })
    cache.set(resource, request)
  }
  return cache.get(resource)
}

/** Load several resources in parallel: getMany(['orders','products']) */
export async function getMany(resources) {
  const values = await Promise.all(resources.map(get))
  return Object.fromEntries(resources.map((name, i) => [name, values[i]]))
}

export function clearCache() {
  cache.clear()
}

export { ApiError }
