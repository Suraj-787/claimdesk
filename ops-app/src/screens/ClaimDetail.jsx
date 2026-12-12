import { useState } from 'react'
import { api, inr, FLAG_MEANING, FLAG_TONE, STATUS_TONE } from '../api'
import { Panel, Chip, Button, Field, inputCls } from '../components/ui'

// Screen 2 + 3: one claim. Why the engine decided what it decided, then what
// the officer can do about it. Everything is on one scrollable page.
export default function ClaimDetail({ claim, onBack, onChanged }) {
  // Shared with the copilot panel: "use this draft" pre-fills the note here.
  const [note, setNote] = useState('')
  const [amount, setAmount] = useState('')
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800">
      <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-3">
        <div className="flex items-center gap-3">
          <Button variant="secondary" onClick={onBack}>← Queue</Button>
          <h1 className="text-base font-semibold">{claim.claim_id}</h1>
          <Chip tone={STATUS_TONE[claim.status]}>{claim.status}</Chip>
          {claim.sla_breached && <Chip tone="red">SLA breached</Chip>}
        </div>
        <p className="text-xs text-slate-400">age {claim.reported_at?.replace('T', ' ')}</p>
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-3 gap-4 px-6 py-4">
        <div className="col-span-2 space-y-4">
          <DecisionCard claim={claim} />
          <PolicyCard claim={claim} />
          <DocsAndEstimate claim={claim} />
          <OutboxPanel claim={claim} />
          <AuditPanel claim={claim} />
        </div>
        <div className="space-y-4">
          {['MANUAL_REVIEW', 'SENIOR_REVIEW'].includes(claim.status) && (
            <CopilotPanel claim={claim} note={note} amount={amount}
              setNote={setNote} setAmount={setAmount} />
          )}
          <ActionsPanel claim={claim} onChanged={onChanged}
            note={note} setNote={setNote} amount={amount} setAmount={setAmount} />
        </div>
      </div>
    </div>
  )
}

// The most important card: why the engine did what it did. No black box.
function DecisionCard({ claim }) {
  return (
    <Panel title="Engine decision">
      {claim.decision ? (
        <div>
          <div className="flex items-center gap-2">
            <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-semibold text-white">{claim.decision.rule_id}</span>
            <p className="text-sm font-medium text-slate-800">{claim.decision.reason.split(': ').slice(1).join(': ')}</p>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
            <div><p className="text-xs text-slate-400">Estimated payout</p><p className="font-semibold tabular-nums">{inr(claim.estimated_payable_inr)}</p></div>
            <div><p className="text-xs text-slate-400">Gross estimate</p><p className="tabular-nums">{inr(claim.decision.gross_inr)}</p></div>
            <div><p className="text-xs text-slate-400">NCB at stake</p><p className="tabular-nums">{inr(claim.decision.ncb_at_stake_inr)}</p></div>
          </div>
        </div>
      ) : (
        <p className="text-sm italic text-slate-400">Filed before auto-triage — no engine decision stored.</p>
      )}
    </Panel>
  )
}

function PolicyCard({ claim }) {
  return (
    <Panel title="Policy & vehicle">
      <div className="grid grid-cols-4 gap-3 text-sm">
        <div><p className="text-xs text-slate-400">Customer</p>{claim.customer_first_name || '—'}</div>
        <div><p className="text-xs text-slate-400">Policy</p>{claim.policy_no}</div>
        <div><p className="text-xs text-slate-400">Car</p>{claim.vehicle ? `${claim.vehicle.make_model}` : '—'}<span className="block text-xs text-slate-400">{claim.vehicle?.reg_no}</span></div>
        <div><p className="text-xs text-slate-400">Garage</p>{claim.garage_name || claim.garage_id}
          <Chip tone={claim.garage_network ? 'emerald' : 'amber'}>{claim.garage_network ? 'network' : 'non-network'}</Chip>
        </div>
      </div>
      <p className="mt-3 text-sm text-slate-600">“{claim.description}”</p>
      {claim.flags.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          {claim.flags.map((f) => (
            <Chip key={f} tone={FLAG_TONE[f]}>{f} — {FLAG_MEANING[f] || ''}</Chip>
          ))}
        </div>
      )}
    </Panel>
  )
}

function DocsAndEstimate({ claim }) {
  return (
    <div className="grid grid-cols-2 gap-4">
      <Panel title="Documents">
        <ul className="space-y-1.5 text-sm">
          {claim.documents_submitted.map((d) => (
            <li key={d}>✅ {d.replaceAll('_', ' ')}</li>
          ))}
          {/* Computed on the fly by the backend — works for seeds too. */}
          {claim.missing_documents.map((d) => (
            <li key={d} className="text-amber-700">⬜ {d.replaceAll('_', ' ')} <span className="text-xs text-amber-500">missing</span></li>
          ))}
          {claim.documents_submitted.length + claim.missing_documents.length === 0 && (
            <li className="text-slate-400">None recorded.</li>
          )}
        </ul>
      </Panel>
      <Panel title="Estimate">
        <table className="w-full text-sm">
          <tbody>
            {(claim.decision?.payout_breakdown || claim.estimate || []).map((l) => (
              <tr key={l.item}>
                <td className="py-1">{l.item}</td>
                <td className="py-1 text-xs text-slate-400">{l.part_type}{l.dep_percent ? ` −${l.dep_percent}%` : ''}</td>
                <td className="py-1 text-right tabular-nums">{inr(Math.round(l.after_dep_inr ?? l.amount_inr))}</td>
              </tr>
            ))}
            <tr className="border-t border-slate-100">
              <td className="pt-1.5 text-xs text-slate-400" colSpan={2}>less deductible</td>
              <td className="pt-1.5 text-right text-xs tabular-nums text-slate-400">−₹1,000</td>
            </tr>
            <tr>
              <td className="font-medium" colSpan={2}>Estimated payable</td>
              <td className="text-right font-semibold tabular-nums">{inr(claim.displayed_payout_inr)}</td>
            </tr>
          </tbody>
        </table>
      </Panel>
    </div>
  )
}

function OutboxPanel({ claim }) {
  return (
    <Panel title="Messages sent">
      {claim.outbox.length === 0 && <p className="text-sm text-slate-400">None.</p>}
      <ul className="space-y-1.5 text-sm">
        {claim.outbox.map((m) => (
          <li key={m.id} className="flex items-center justify-between">
            <Chip tone={m.template === 'APPROVED' ? 'emerald' : 'stone'}>{m.template}</Chip>
            <span className="text-xs text-slate-400">{m.to_role} · {m.created_at?.replace('T', ' ')}</span>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

function AuditPanel({ claim }) {
  return (
    <Panel title="Audit trail">
      <ol className="space-y-0">
        {claim.audit_log.map((a) => (
          <li key={a.id} className="relative border-l border-slate-200 pb-4 pl-4 last:pb-0">
            <span className="absolute -left-[5px] top-1 h-2 w-2 rounded-full bg-slate-300" />
            <p className="text-sm">{a.note}</p>
            <p className="mt-0.5 text-xs text-slate-400">{a.actor} · {a.action} · {a.at?.replace('T', ' ')}</p>
          </li>
        ))}
        {claim.audit_log.length === 0 && <p className="text-sm text-slate-400">No entries yet.</p>}
      </ol>
    </Panel>
  )
}

// Level 3B: reviewer copilot. It investigates with read-only tools and
// recommends; the label says it plainly — AI suggestion, you decide.
// Nothing it produces acts by itself: the draft only pre-fills the note.
const REC_TONE = { APPROVE: 'emerald', REJECT: 'red', REQUEST_INFO: 'amber', ESCALATE: 'violet', UNAVAILABLE: 'stone' }
const REC_LABEL = { APPROVE: 'Approve', REJECT: 'Reject', REQUEST_INFO: 'Request info', ESCALATE: 'Escalate to a human', UNAVAILABLE: 'Unavailable' }

function CopilotPanel({ claim, note, amount, setNote, setAmount }) {
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showTrace, setShowTrace] = useState(false)

  async function ask() {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      setResult(await api.copilot(claim.claim_id))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title="AI suggestion — you decide">
      {!result ? (
        <div>
          <p className="text-xs text-slate-400">
            The copilot reads the claim, policy, history and rulebook — and recommends.
            It can't change anything; every decision stays with you.
          </p>
          <Button className="mt-2 w-full" disabled={busy} onClick={ask}>
            {busy ? 'Investigating…' : 'Ask copilot'}
          </Button>
          {error && <p className="mt-2 text-xs text-red-600">{error}</p>}
        </div>
      ) : (
        <div className="space-y-3">
          {result.recommendation === 'UNAVAILABLE' ? (
            <p className="text-sm text-slate-600">{result.escalated_reason}</p>
          ) : (
            <>
              <div className="flex items-center justify-between">
                <Chip tone={REC_TONE[result.recommendation]}>{REC_LABEL[result.recommendation]}</Chip>
                {result.amount != null && (
                  <span className="text-sm font-semibold tabular-nums">{inr(result.amount)}</span>
                )}
              </div>
              {result.escalated_reason && (
                <p className="rounded-md bg-violet-50 px-2 py-1.5 text-xs text-violet-700">{result.escalated_reason}</p>
              )}
              <ul className="space-y-2">
                {result.reasons.map((r, i) => (
                  <li key={i} className="text-sm leading-snug text-slate-700">
                    {r.text}
                    {r.clause && <span className="ml-1.5"><Chip tone="stone">{r.clause}</Chip></span>}
                  </li>
                ))}
              </ul>
              {result.draft_message && (
                <div className="rounded-md border border-slate-200 bg-slate-50 p-2.5">
                  <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
                    Draft message to customer — review before sending
                  </p>
                  <p className="mt-1 text-sm text-slate-700">{result.draft_message}</p>
                  <Button variant="secondary" className="mt-2 w-full"
                    onClick={() => {
                      setNote(result.draft_message)
                      if (result.amount != null && !amount) setAmount(String(result.amount))
                    }}>
                    Use this draft
                  </Button>
                </div>
              )}
            </>
          )}
          <button className="w-full text-left text-xs text-slate-400 hover:text-slate-600"
            onClick={() => setShowTrace(!showTrace)}>
            {showTrace ? '▾ Hide' : '▸ Show'} tool calls ({result.steps} steps, {result.tool_calls.length} calls)
          </button>
          {showTrace && (
            <ol className="max-h-72 space-y-1.5 overflow-y-auto rounded-md bg-slate-900 p-2.5">
              {result.tool_calls.map((t, i) => (
                <li key={i} className="text-[11px] leading-snug text-slate-300">
                  <span className="text-emerald-400">{t.name}</span>({JSON.stringify(t.args)})
                  <span className="block break-all text-slate-500">{t.result}</span>
                </li>
              ))}
            </ol>
          )}
          <p className="text-[11px] text-slate-400">
            {busy ? '' : 'Suggestion only — verify before acting.'}
            {!busy && <button className="ml-2 underline" onClick={ask} disabled={busy}>ask again</button>}
          </p>
        </div>
      )}
    </Panel>
  )
}

// Actions panel. REJECT_RECOMMENDED gets its own choice: confirm the
// rejection (which tells the customer) or send it back for review.
function ActionsPanel({ claim, onChanged, note, setNote, amount, setAmount }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function act(fn) {
    setBusy(true)
    setError('')
    try {
      await fn()
      onChanged()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Panel title="Actions">
      <div className="space-y-4">
        {claim.status === 'REJECT_RECOMMENDED' && (
          <div className="rounded-md border border-red-200 bg-red-50 p-3">
            <p className="text-xs font-medium text-red-800">Engine recommends rejection — your call:</p>
            <div className="mt-2 flex gap-2">
              <Button variant="danger" disabled={busy || !note}
                onClick={() => act(() => api.setStatus(claim.claim_id, 'REJECTED', note))}
                title="Note required — this tells the customer">
                Confirm rejection
              </Button>
              <Button variant="secondary" disabled={busy}
                onClick={() => act(() => api.setStatus(claim.claim_id, 'MANUAL_REVIEW', note || 'sent back for review'))}>
                Send back for review
              </Button>
            </div>
            <p className="mt-1 text-[11px] text-red-600">Confirming sends the rejection to the customer. A note is required.</p>
          </div>
        )}

        <div className="flex gap-2">
          <Field label="Approve amount (₹)">
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} placeholder="e.g. 6750" />
          </Field>
          <div className="flex items-end">
            <Button variant="success" disabled={busy || !amount}
              onClick={() => act(() => api.setStatus(claim.claim_id, 'APPROVED', note || 'approved by handler', Number(amount)))}>
              Approve
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {['MANUAL_REVIEW', 'SENIOR_REVIEW'].map((s) => (
            <Button key={s} variant="secondary" disabled={busy || claim.status === s}
              onClick={() => act(() => api.setStatus(claim.claim_id, s, note || `moved to ${s}`))}>
              → {s === 'MANUAL_REVIEW' ? 'Manual review' : 'Senior review'}
            </Button>
          ))}
          <Button variant="secondary" disabled={busy}
            onClick={() => act(() => api.setStatus(claim.claim_id, 'DOCS_PENDING', note || 'awaiting documents'))}>
            Request docs
          </Button>
        </div>

        <Field label="Payout override (₹) — note mandatory">
          <div className="flex gap-2">
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputCls} />
            <Button disabled={busy || !amount || !note}
              onClick={() => act(() => api.overridePayout(claim.claim_id, Number(amount), note))}>
              Override
            </Button>
          </div>
        </Field>

        <Field label="Note">
          <textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls}
            placeholder="Required for rejections and overrides" />
        </Field>
        <Button variant="secondary" disabled={busy || !note} onClick={() => act(() => api.addNote(claim.claim_id, note))}>
          Add note to audit
        </Button>

        {error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    </Panel>
  )
}
