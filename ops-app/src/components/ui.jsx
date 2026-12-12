export function Panel({ title, children, right }) {
  return (
    <div className="rounded-lg border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</h2>
        {right}
      </div>
      <div className="p-4">{children}</div>
    </div>
  )
}

const TONES = {
  red: 'bg-red-100 text-red-700', amber: 'bg-amber-100 text-amber-800',
  emerald: 'bg-emerald-100 text-emerald-700', blue: 'bg-sky-100 text-sky-700',
  violet: 'bg-violet-100 text-violet-700', stone: 'bg-slate-100 text-slate-600',
}

export function Chip({ tone = 'stone', title, children }) {
  return (
    <span title={title} className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-medium ${TONES[tone] || TONES.stone}`}>
      {children}
    </span>
  )
}

export function Button({ children, onClick, disabled, variant = 'primary', className = '' }) {
  const styles = {
    primary: 'bg-slate-800 text-white hover:bg-slate-700',
    danger: 'bg-red-700 text-white hover:bg-red-600',
    success: 'bg-emerald-700 text-white hover:bg-emerald-600',
    secondary: 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50',
  }
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`rounded-md px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${styles[variant]} ${className}`}
    >
      {children}
    </button>
  )
}

export function Field({ label, children }) {
  return (
    <label className="block">
      <span className="text-xs font-medium text-slate-500">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  )
}

export const inputCls = 'w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm focus:border-slate-500 focus:outline-none'
