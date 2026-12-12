const BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'
const ACTOR = 'priya' // demo: single handler; auth is explicitly out of scope

async function req(path, method = 'GET', body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.detail || 'Request failed')
  return data
}

export const api = {
  claims: () => req('/api/claims?sort=age'),
  claim: (id) => req(`/api/claims/${id}`),
  setStatus: (id, status, note, amount_inr) =>
    req(`/api/claims/${id}/status`, 'PATCH', { status, note, amount_inr, actor: ACTOR }),
  addNote: (id, note) => req(`/api/claims/${id}/notes`, 'POST', { note, actor: ACTOR }),
  overridePayout: (id, amount, note) => req(`/api/claims/${id}/payout`, 'PATCH', { amount, note, actor: ACTOR }),
  copilot: (id) => req(`/api/claims/${id}/copilot`, 'POST', {}),
  runSla: () => req('/api/admin/run-sla', 'POST', {}),
}

export const inr = (n) => (n == null ? '—' : '₹' + Number(n).toLocaleString('en-IN'))

// One-line meaning per flag, so the queue reads without a manual.
export const FLAG_MEANING = {
  EARLY_CLAIM: 'Incident within 15 days of policy start',
  LATE_INTIMATION: 'Reported more than 7 days after the incident',
  DUPLICATE_SUSPECTED: 'Another claim on this policy within 3 days',
  TOTAL_LOSS_CANDIDATE: 'Estimate is over 75% of the car\'s IDV',
  HIGH_VALUE: 'Estimated payout over ₹1,00,000',
  ZERO_DEP_EXHAUSTED: 'Zero-dep already used twice this policy year',
  NCB_ADVISORY: 'Customer is deciding if claiming is worth it',
  POLICY_INACTIVE: 'Policy was not active on the incident date',
  EXCLUSION: 'A policy exclusion applies',
}

export const FLAG_TONE = {
  POLICY_INACTIVE: 'red', EXCLUSION: 'red',
  DUPLICATE_SUSPECTED: 'amber', LATE_INTIMATION: 'amber', EARLY_CLAIM: 'amber',
  TOTAL_LOSS_CANDIDATE: 'amber', HIGH_VALUE: 'amber', ZERO_DEP_EXHAUSTED: 'amber',
  NCB_ADVISORY: 'blue',
}

// Ops sees internal names — that's the point of this app.
export const STATUS_TONE = {
  SENIOR_REVIEW: 'violet', MANUAL_REVIEW: 'blue', REJECT_RECOMMENDED: 'red',
  CUSTOMER_CONFIRMATION_PENDING: 'amber', DOCS_PENDING: 'stone',
  FAST_TRACK_APPROVED: 'emerald', APPROVED: 'emerald', SETTLED: 'emerald',
  REJECTED: 'red', AUTO_CLOSED: 'stone', WITHDRAWN: 'stone',
}

// Buckets for the queue. "Needs action" is what a human must touch —
// the first thing Priya sees; auto-handled claims are a click away.
export const NEEDS_ACTION = ['SENIOR_REVIEW', 'MANUAL_REVIEW', 'REJECT_RECOMMENDED',
  'CUSTOMER_CONFIRMATION_PENDING']
export const AUTO_HANDLED = ['FAST_TRACK_APPROVED', 'APPROVED', 'SETTLED', 'REJECTED',
  'AUTO_CLOSED', 'WITHDRAWN']

export function ageHours(reportedAt, now = new Date()) {
  const h = (now - new Date(reportedAt)) / 36e5
  if (h < 1) return '<1h'
  if (h < 48) return `${Math.floor(h)}h`
  return `${Math.floor(h / 24)}d`
}
