// localStorage wrapper. Storage can throw (private mode, quota) — the app
// must survive that, so every access is guarded and failures are invisible.
const KEY = 'claimdesk.session.v1'

export function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || 'null')
  } catch {
    return null
  }
}

export function saveSession(session) {
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch {
    /* private mode or quota — filing still works, just no resume */
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* ignore */
  }
}
