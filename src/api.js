// Thin client for /api/v1/customer/bill-payment (and the customer login it needs).
// Every response from the backend is { success, code, message, data, meta?, errors? }.

const BASE = '/api/v1/customer/bill-payment'
const AUTH = '/api/v1/auth/customer'
const TOKEN_KEY = 'qwikkie.token'
const USER_KEY = 'qwikkie.user'

export const session = {
  get token() {
    return localStorage.getItem(TOKEN_KEY)
  },
  get user() {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null')
    } catch {
      return null
    }
  },
  set(token, user = null) {
    localStorage.setItem(TOKEN_KEY, token)
    if (user) localStorage.setItem(USER_KEY, JSON.stringify(user))
  },
  clear() {
    localStorage.removeItem(TOKEN_KEY)
    localStorage.removeItem(USER_KEY)
  },
}

export class ApiError extends Error {
  constructor(message, status, errors) {
    super(message)
    this.status = status
    this.errors = errors || null
  }
}

async function request(url, { method = 'GET', body, query } = {}) {
  const qs = query
    ? '?' + new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '' && v != null)).toString()
    : ''
  const headers = { Accept: 'application/json' }
  if (body) headers['Content-Type'] = 'application/json'
  if (session.token) headers.Authorization = `Bearer ${session.token}`

  let res
  try {
    res = await fetch(url + qs, { method, headers, body: body ? JSON.stringify(body) : undefined })
  } catch {
    throw new ApiError('Could not reach the server. Is the Laravel backend running?', 0)
  }

  const json = await res.json().catch(() => null)
  if (res.status === 401) session.clear()
  if (!res.ok || json?.success === false) {
    throw new ApiError(json?.message || `Request failed (${res.status})`, res.status, json?.errors)
  }
  return json
}

const data = (p) => p.then((j) => j.data)

export const api = {
  // --- login (two steps: password, then the OTP that was sent) ---
  loginInitiate: (identity, password) =>
    request(`${AUTH}/login/initiate`, { method: 'POST', body: { ...identity, password, role: 'customer' } }),
  loginVerify: (identity, otp_code) =>
    data(request(`${AUTH}/login/verify`, { method: 'POST', body: { ...identity, otp_code, role: 'customer' } })),

  // --- public catalogue ---
  categories: (country = 'NG') => data(request(`${BASE}/categories`, { query: { country } })),
  billers: (slug, country = 'NG') =>
    data(request(`${BASE}/categories/${encodeURIComponent(slug)}/billers`, { query: { country } })),
  biller: (code) => data(request(`${BASE}/billers/${encodeURIComponent(code)}`)),

  // --- the signed-in customer ---
  savedAccounts: () => data(request(`${BASE}/saved-accounts`)),
  deleteSavedAccount: (id) => request(`${BASE}/saved-accounts/${id}`, { method: 'DELETE' }),
  transactions: (query) => request(`${BASE}/transactions`, { query }), // returns { data, meta }
  transaction: (reference) => data(request(`${BASE}/transactions/${encodeURIComponent(reference)}`)),

  validateAccount: (biller, fields) =>
    data(request(`${BASE}/validate-account`, { method: 'POST', body: { biller, fields } })),
  pay: (payload) => request(`${BASE}/pay`, { method: 'POST', body: payload }), // 202; keep message
  refresh: (reference) =>
    request(`${BASE}/transactions/${encodeURIComponent(reference)}/refresh`, { method: 'POST' }),
}
