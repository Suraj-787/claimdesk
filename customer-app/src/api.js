const BASE = import.meta.env.VITE_API_BASE || 'http://localhost:8000'

async function call(path, body) {
  const res = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.detail || 'Something went wrong. Please try again.')
  return data
}

export const api = {
  lookup: (policy_no, reg_no) => call('/api/customer/lookup', { policy_no, reg_no }),
  preview: (claim) => call('/api/claims/preview', claim),
  submit: (claim) => call('/api/claims', claim),
  claim: (id) => fetch(`${BASE}/api/claims/${id}`).then(r => r.json()),
  myClaims: (policy_no) => fetch(`${BASE}/api/claims?policy_no=${policy_no}`).then(r => r.json()),
  markDocs: (id, received) => call(`/api/claims/${id}/documents`, { received }),
  customerDecision: (id, proceed) => call(`/api/claims/${id}/customer-decision`, { proceed }),
}

export const inr = (n) => '₹' + Number(n || 0).toLocaleString('en-IN')

// The repair-estimate document is the customer's garage quote; they may not
// have it in hand yet, so it starts checked with a gentle note.
export const DOC_INFO = {
  RC: { why: 'Proves the car is yours.' },
  DRIVING_LICENCE: { why: 'Confirms the driver was licensed.' },
  REPAIR_ESTIMATE: { why: 'The quote from your garage. Your garage can share this later if you don\'t have it yet.' },
  PHOTOS: { why: 'A few clear photos of the damage help us assess faster.' },
  FIR: { why: 'Required by the police for theft claims.' },
  BOTH_KEYS: { why: 'Both car keys must be returned on a theft claim.' },
}

export const REQUIRED_DOCS = {
  accident: ['RC', 'DRIVING_LICENCE', 'REPAIR_ESTIMATE', 'PHOTOS'],
  theft: ['RC', 'DRIVING_LICENCE', 'FIR', 'BOTH_KEYS'],
  flood: ['RC', 'PHOTOS', 'REPAIR_ESTIMATE'],
  glass: ['RC', 'PHOTOS', 'REPAIR_ESTIMATE'],
}

export const CLAIM_TYPES = [
  { id: 'accident', label: 'Accident', hint: 'A collision or impact' },
  { id: 'theft', label: 'Theft', hint: 'The car was stolen' },
  { id: 'flood', label: 'Flood', hint: 'Water damage' },
  { id: 'glass', label: 'Glass', hint: 'Windshield or windows' },
]

// Plain words for each status, and what happens next.
// INTERNAL NAMES NEVER SHOW. A rejection is only ever "under review" here:
// per the rules, a human confirms every rejection before the customer is told.
export const STATUS_COPY = {
  DOCS_PENDING: { now: 'Waiting for your documents', next: 'Once your documents are in, our team checks the claim and decides.' },
  MANUAL_REVIEW: { now: 'Our team is reviewing your claim', next: 'We\'ll update you as soon as there\'s a decision — usually within 2 working days.' },
  SENIOR_REVIEW: { now: 'Our team is reviewing your claim', next: 'We\'ll update you as soon as there\'s a decision — usually within 2 working days.' },
  REJECT_RECOMMENDED: { now: 'Our team is reviewing your claim', next: 'A senior officer personally reviews claims like this. Nothing is decided yet.' },
  CUSTOMER_CONFIRMATION_PENDING: { now: 'Your decision is needed', next: 'Open your messages below — you decide whether to go ahead with this claim.' },
  FAST_TRACK_APPROVED: { now: 'Approved', next: 'Your garage can start the repair. Payment goes directly to network garages.' },
  APPROVED: { now: 'Approved', next: 'Your garage can start the repair. Payment goes directly to network garages.' },
  SETTLED: { now: 'Settled', next: 'This claim is complete. The payment has been made.' },
  REJECTED: { now: 'We\'re unable to approve this claim', next: 'After a full review, this claim can\'t be paid under your policy terms. The reason is below — and if it doesn\'t look right, call us and we\'ll take another look.' },
  AUTO_CLOSED: { now: 'Closed', next: 'The claim was closed because documents didn\'t arrive in time. You can call us to reopen it.' },
  WITHDRAWN: { now: 'Withdrawn', next: 'You chose not to go ahead. Your no-claim bonus is safe.' },
}
