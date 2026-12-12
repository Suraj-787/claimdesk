import { useState } from 'react'
import { inr, ageHours, NEEDS_ACTION, AUTO_HANDLED, FLAG_MEANING, FLAG_TONE, STATUS_TONE } from '../api'
import { Chip, Button, Field, inputCls } from '../components/ui'

const STATUSES = ['SENIOR_REVIEW', 'MANUAL_REVIEW', 'REJECT_RECOMMENDED', 'CUSTOMER_CONFIRMATION_PENDING',
  'DOCS_PENDING', 'FAST_TRACK_APPROVED', 'APPROVED', 'SETTLED', 'REJECTED', 'AUTO_CLOSED', 'WITHDRAWN']
const FLAGS = Object.keys(FLAG_MEANING)

// Screen 1: the queue. What needs a human first; everything else on demand.
export default function Queue({ claims, onOpen, onRunSla, slaResult, onDismissSla }) {
  const [tab, setTab] = useState('needs')
  const [sort, setSort] = useState('default') // follows the tab's default until toggled
  const [status, setStatus] = useState('')
  const [flag, setFlag] = useState('')
  const [type, setType] = useState('')
  const [network, setNetwork] = useState('')
  const [breached, setBreached] = useState(false)

  if (!claims) return <div className="p-10 text-sm text-slate-400">Loading queue…</div>

  // "Docs just received": still DOCS_PENDING, but the customer ticked a doc
  // (per PO only ops moves these forward).
  const docsJustIn = (c) => c.status === 'DOCS_PENDING' && c.docs_received

  const needsAction = claims.filter((c) =>
    NEEDS_ACTION.includes(c.status) || docsJustIn(c))
  const autoHandled = claims.filter((c) => AUTO_HANDLED.includes(c.status))

  let rows = tab === 'needs' ? needsAction : claims
  if (tab === 'all') rows = claims
  if (status) rows = rows.filter((c) => c.status === status)
  if (flag) rows = rows.filter((c) => c.flags.includes(flag))
  if (type) rows = rows.filter((c) => c.claim_type === type)
  if (network) rows = rows.filter((c) => String(c.garage_network) === network)
  if (breached) rows = rows.filter((c) => c.sla_breached)

  // Sorting depends on the tab + toggle. "Needs action" defaults to oldest
  // waiting (most urgent on top) with SLA-breached above; the toggle also
  // offers newest first. "All"/"auto" default to newest.
  const isNew = (c) => Date.now() - new Date(c.reported_at) < 36e5
  const defaultSort = tab === 'needs' ? 'oldest' : 'newest'
  const effectiveSort = sort === 'default' ? defaultSort : sort
  rows = [...rows].sort((a, b) => {
    if (effectiveSort === 'oldest') {
      return Number(b.sla_breached) - Number(a.sla_breached) || a.reported_at.localeCompare(b.reported_at)
    }
    return b.reported_at.localeCompare(a.reported_at)
  })

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      {/* Header */}
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <div>
          <h1 className="text-base font-semibold">Claims queue</h1>
          <p className="text-xs text-slate-400">{claims.length} claims · {needsAction.length} need a human</p>
        </div>
        <div className="flex items-center gap-2">
          {slaResult && (
            <div className="rounded-md border border-sky-200 bg-sky-50 px-3 py-1.5 text-xs text-sky-800">
              {slaResult.length === 0
                ? 'SLA run: nothing was due.'
                : `SLA run: ${slaResult.map((a) => `${a.claim_id} ${a.action}`).join(' · ')}`}
              <button onClick={onDismissSla} className="ml-2 text-sky-500 hover:text-sky-700">✕</button>
            </div>
          )}
          <Button variant="secondary" onClick={onRunSla}>Run SLA now</Button>
        </div>
      </header>

      <div className="mx-auto max-w-7xl px-6 py-4">
        {/* Tabs with counts */}
        <div className="flex gap-1 border-b border-slate-200">
          {[['needs', `Needs action (${needsAction.length})`], ['all', `All (${claims.length})`], ['auto', `Auto-handled (${autoHandled.length})`]].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-medium ${tab === id ? 'border-slate-800 text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-700'}`}>
              {label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="mt-3 flex flex-wrap items-end gap-2">
          <Field label="Status">
            <select value={status} onChange={(e) => setStatus(e.target.value)} className={inputCls}>
              <option value="">All</option>
              {STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Flag">
            <select value={flag} onChange={(e) => setFlag(e.target.value)} className={inputCls}>
              <option value="">All</option>
              {FLAGS.map((f) => <option key={f}>{f}</option>)}
            </select>
          </Field>
          <Field label="Type">
            <select value={type} onChange={(e) => setType(e.target.value)} className={inputCls}>
              <option value="">All</option>
              {['accident', 'theft', 'flood', 'glass'].map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
          <Field label="Garage">
            <select value={network} onChange={(e) => setNetwork(e.target.value)} className={inputCls}>
              <option value="">All</option>
              <option value="true">Network (cashless)</option>
              <option value="false">Non-network</option>
            </select>
          </Field>
          <label className="flex items-center gap-2 pb-1.5 text-sm text-slate-600">
            <input type="checkbox" checked={breached} onChange={(e) => setBreached(e.target.checked)} className="h-4 w-4 accent-slate-700" />
            SLA breached only
          </label>
          <Field label="Sort">
            <select value={sort} onChange={(e) => setSort(e.target.value)} className={inputCls}>
              <option value="default">{tab === 'needs' ? 'Oldest waiting' : 'Newest first'}</option>
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest waiting</option>
            </select>
          </Field>
        </div>

        {/* Table */}
        <table className="mt-3 w-full border-separate border-spacing-0 text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
              {['Claim', 'Customer / car', 'Type', 'Status', 'Flags', 'Payout', 'Age', ''].map((h) => (
                <th key={h} className="border-b border-slate-200 py-2 pr-3 font-medium">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((c) => (
              <tr key={c.claim_id} className="hover:bg-white">
                <td className="border-b border-slate-100 py-2.5 pr-3 font-medium text-slate-900">
                  {c.claim_id}
                  {isNew(c) && (
                    <span title="Filed in the last hour" className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 align-middle">NEW</span>
                  )}
                </td>
                <td className="border-b border-slate-100 py-2.5 pr-3">
                  {c.customer_first_name || '—'}
                  <span className="block text-xs text-slate-400">{c.vehicle ? `${c.vehicle.make_model} · ${c.vehicle.reg_no}` : ''}</span>
                </td>
                <td className="border-b border-slate-100 py-2.5 pr-3 capitalize">{c.claim_type}</td>
                <td className="border-b border-slate-100 py-2.5 pr-3">
                  <Chip tone={STATUS_TONE[c.status]}>
                    {c.status === 'DOCS_PENDING' && docsJustIn(c) ? 'DOCS_PENDING · new docs' : c.status}
                  </Chip>
                </td>
                <td className="border-b border-slate-100 py-2.5 pr-3">
                  <div className="flex flex-wrap gap-1">
                    {c.flags.length === 0 && <span className="text-xs text-slate-300">—</span>}
                    {c.flags.map((f) => (
                      <Chip key={f} tone={FLAG_TONE[f]} title={FLAG_MEANING[f]}>{f}</Chip>
                    ))}
                  </div>
                </td>
                <td className="border-b border-slate-100 py-2.5 pr-3 tabular-nums">{inr(c.displayed_payout_inr)}</td>
                <td className="border-b border-slate-100 py-2.5 pr-3">
                  {ageHours(c.reported_at)}
                  {c.sla_breached && <span title="SLA breached (>48h in review)" className="ml-1.5">🔴</span>}
                </td>
                <td className="border-b border-slate-100 py-2.5">
                  <Button variant="secondary" onClick={() => onOpen(c.claim_id)}>Open</Button>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <tr><td colSpan={8} className="py-10 text-center text-sm text-slate-400">Nothing here. {tab === 'needs' ? 'Breach some coffee.' : ''}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
