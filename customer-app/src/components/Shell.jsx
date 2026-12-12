export default function Shell({ title, subtitle, children, footer }) {
  return (
    <div className="min-h-screen bg-stone-50 text-stone-800 flex justify-center">
      <div className="w-full max-w-md px-5 py-8">
        <p className="text-xs uppercase tracking-widest text-stone-400">SureDrive claims</p>
        <h1 className="mt-1 text-2xl font-semibold text-stone-900">{title}</h1>
        {subtitle && <p className="mt-2 text-sm text-stone-500 leading-relaxed">{subtitle}</p>}
        <div className="mt-6">{children}</div>
        {footer}
      </div>
    </div>
  )
}

export function Button({ children, onClick, disabled, variant = 'primary' }) {
  const styles = variant === 'primary'
    ? 'bg-emerald-700 text-white active:bg-emerald-800 disabled:bg-stone-300'
    : 'bg-white text-stone-700 border border-stone-300 active:bg-stone-100'
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`w-full rounded-xl py-3.5 text-base font-medium transition-colors disabled:cursor-not-allowed ${styles}`}
    >
      {children}
    </button>
  )
}

export function Card({ children, onClick, selected }) {
  const base = 'rounded-xl border bg-white p-4 text-left w-full'
  const sel = selected ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-stone-200'
  return onClick
    ? <button onClick={onClick} className={`${base} ${sel} transition-shadow`}>{children}</button>
    : <div className={`${base} ${sel}`}>{children}</div>
}

export function Badge({ tone = 'stone', children }) {
  const tones = {
    emerald: 'bg-emerald-100 text-emerald-800',
    amber: 'bg-amber-100 text-amber-800',
    stone: 'bg-stone-100 text-stone-600',
  }
  return (
    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${tones[tone]}`}>
      {children}
    </span>
  )
}

export function Error({ message }) {
  if (!message) return null
  return (
    <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
      {message}
    </div>
  )
}
