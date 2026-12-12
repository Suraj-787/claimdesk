import { useEffect, useState } from 'react'
import { api, inr, STATUS_COPY } from '../api'
import Shell, { Button, Card, Badge } from '../components/Shell'

// Screen 4: track the claim — timeline, what we need, what's next, messages.
export default function Track({ claimId, lookup, onHome }) {
  const [claim, setClaim] = useState(null)
  const [confirming, setConfirming] = useState(null)

  useEffect(() => {
    api.claim(claimId).then(setClaim)
    // Ops moves claims forward while the customer watches; pick it up
    // every 15s without a reload. Stops when the tab is hidden.
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') api.claim(claimId).then(setClaim)
    }, 15000)
    return () => clearInterval(t)
  }, [claimId])

  async function confirmDoc(doc) {
    setConfirming(doc)
    try {
      await api.markDocs(claimId, [doc])
      setClaim(await api.claim(claimId)) // refresh: doc leaves "missing"
    } finally {
      setConfirming(null)
    }
  }

  if (!claim) return <Shell title="Loading your claim…"><p className="text-sm text-stone-500">One moment.</p></Shell>

  // Fallback copy keeps internal status names from ever reaching the customer.
  const copy = STATUS_COPY[claim.status] || { now: 'Our team is reviewing your claim', next: 'We\'ll update you as soon as there\'s a decision.' }

  async function decide(proceed) {
    await api.customerDecision(claim.claim_id, proceed)
    setClaim(await api.claim(claimId))
  }
  // Computed by the backend for every claim (seeds included).
  const missing = claim.missing_documents || []
  const payout = claim.approved_amount_inr || claim.estimated_payable_inr

  // Four calm stages; the current one is highlighted.
  const stages = [
    { label: 'Filed', done: true },
    { label: 'Being checked', done: !['DOCS_PENDING'].includes(claim.status) },
    // REJECT_RECOMMENDED is NOT an end state for the customer: a human still
    // has to confirm it, so the "Decision" stage only lights up for real outcomes.
    { label: 'Decision', done: ['FAST_TRACK_APPROVED', 'APPROVED', 'SETTLED', 'AUTO_CLOSED', 'WITHDRAWN', 'REJECTED'].includes(claim.status) },
    { label: 'Money paid', done: ['SETTLED'].includes(claim.status) },
  ]

  return (
    <Shell
      title={`Claim ${claim.claim_id}`}
      subtitle={`${lookup?.vehicle ? lookup.vehicle.make_model + ' · ' : ''}${claim.claim_type} on ${claim.incident_date}`}
      footer={<Button variant="secondary" onClick={onHome}>Home</Button>}
    >
      <div className="space-y-5">
        {/* Timeline */}
        <Card>
          <div className="flex items-center">
            {stages.map((s, i) => (
              <div key={s.label} className={`flex-1 ${i > 0 ? 'ml-2' : ''}`}>
                <div className={`h-1.5 rounded-full ${s.done ? 'bg-emerald-600' : 'bg-stone-200'}`} />
                <p className={`mt-2 text-xs ${s.done ? 'text-emerald-800 font-medium' : 'text-stone-400'}`}>{s.label}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 font-medium">{copy.now}</p>
          {copy.next && <p className="mt-1 text-sm leading-relaxed text-stone-600">{copy.next}</p>}
        </Card>

        {/* R6: the customer decides whether claiming is worth it */}
        {claim.status === 'CUSTOMER_CONFIRMATION_PENDING' && (
          <Card>
            <p className="font-medium">Your decision is needed</p>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">
              This claim would pay {inr(claim.estimated_payable_inr)}, but your no-claim discount
              worth {inr(claim.decision?.ncb_at_stake_inr)} would reset at renewal if we pay it.
              You choose what happens.
            </p>
            <div className="mt-3 flex gap-2">
              <button onClick={() => decide(true)}
                className="flex-1 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white active:bg-emerald-800">
                Go ahead with my claim
              </button>
              <button onClick={() => decide(false)}
                className="flex-1 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 active:bg-stone-100">
                I'll pay myself, withdraw
              </button>
            </div>
          </Card>
        )}

        {/* What we need from you — tick off as they find each document.
            Per PO: this acknowledges receipt and logs it, but does NOT
            re-triage; the status stays until a claims handler moves it. */}
        {claim.status === 'DOCS_PENDING' && missing.length > 0 && (
          <Card>
            <p className="font-medium">What we need from you</p>
            <div className="mt-3 space-y-2">
              {missing.map((doc) => (
                <label key={doc} className="flex items-center justify-between gap-3 rounded-lg bg-stone-50 px-3 py-2.5">
                  <span className="text-sm text-stone-700">{doc.replaceAll('_', ' ').toLowerCase()}</span>
                  <button
                    onClick={() => confirmDoc(doc)}
                    disabled={confirming === doc}
                    className="rounded-lg border border-emerald-600 px-3 py-1.5 text-xs font-medium text-emerald-700 active:bg-emerald-50 disabled:opacity-50"
                  >
                    {confirming === doc ? 'Saving…' : "I've got this now"}
                  </button>
                </label>
              ))}
            </div>
            <p className="mt-2 text-xs text-stone-400">Tick these off as you find them — your claim is already lodged.</p>
          </Card>
        )}

        {/* A human-confirmed rejection is a decision: kind, with the reason we gave ops.
            Only REJECT_RECOMMENDED stays "reviewing" — REJECTED is final and shown. */}
        {claim.status === 'REJECTED' && (
          <Card>
            <p className="font-medium">We're unable to approve this claim</p>
            <p className="mt-1 text-sm leading-relaxed text-stone-600">
              After a full review, we can't pay this particular claim under the terms of your policy.
              This doesn't affect the rest of your cover, and your no-claim bonus is untouched.
            </p>
            {claim.audit_log?.filter((a) => a.to_status === 'REJECTED' && a.note).slice(-1).map((a) => (
              <p key={a.id} className="mt-2 rounded-lg bg-stone-50 px-3 py-2 text-sm text-stone-600">
                Reason from our team: {a.note}
              </p>
            ))}
            <p className="mt-2 text-sm text-stone-500">
              If something doesn't look right, call our helpline and we'll gladly take another look.
            </p>
          </Card>
        )}

        {/* Decision so far — never shown while a rejection is only recommended */}
        {payout != null && !['REJECT_RECOMMENDED', 'REJECTED'].includes(claim.status) && (
          <Card>
            <p className="text-sm text-stone-500">Estimated payout so far</p>
            <p className="text-2xl font-semibold text-emerald-800">{inr(payout)}</p>
            {claim.decision?.payout_breakdown?.length > 0 && (
              <div className="mt-3 space-y-1 border-t border-stone-100 pt-3">
                {claim.decision.payout_breakdown.map((line) => (
                  <div key={line.item} className="flex justify-between text-sm text-stone-600">
                    <span>{line.item}{line.dep_percent > 0 ? ` (−${line.dep_percent}%)` : ''}</span>
                    <span>{inr(Math.round(line.after_dep_inr))}</span>
                  </div>
                ))}
                <div className="flex justify-between text-sm text-stone-500">
                  <span>Deductible</span><span>− {inr(1000)}</span>
                </div>
              </div>
            )}
          </Card>
        )}

        {/* Messages (from the outbox) */}
        <div>
          <p className="text-sm font-medium text-stone-700">Messages from us</p>
          <div className="mt-2 space-y-2">
            {claim.outbox.length === 0 && <p className="text-sm text-stone-400">Nothing yet.</p>}
            {claim.outbox.map((m) => <Message key={m.id} msg={m} />)}
          </div>
        </div>
      </div>
    </Shell>
  )
}

function Message({ msg }) {
  const copy = {
    ACK: `We've received your claim (${msg.claim_id}) and it's in our system. Our team takes it from here.`,
    DOCS_MISSING: `We still need: ${msg.payload.missing_documents?.join(', ').toLowerCase() || 'some documents'}. You can share them whenever you're ready.`,
    DOCS_RECEIVED: `Thanks — we've noted that you have: ${msg.payload.documents?.join(', ').toLowerCase() || 'your documents'}. Our team will pick it up from here.`,
    APPROVED: `Good news — your claim is approved for ${inr(msg.payload.amount_inr)}. Your garage can start the repair.`,
    NCB_ADVISORY: `This claim pays ${inr(msg.payload.payout_inr)}, but claiming would reset your no-claim discount worth ${inr(msg.payload.ncb_at_stake_inr)}. Tell us whether to go ahead.`,
    REMINDER: `A gentle reminder: your documents are still pending on this claim.`,
    AUTO_CLOSED: `We closed this claim because the documents didn't arrive in time. Call us if you'd like to reopen it.`,
  }[msg.template]

  return (
    <Card>
      <div className="flex items-center justify-between">
        <Badge tone={msg.template === 'APPROVED' ? 'emerald' : msg.template === 'NCB_ADVISORY' ? 'amber' : 'stone'}>
          {msg.template.replaceAll('_', ' ').toLowerCase()}
        </Badge>
        <span className="text-xs text-stone-400">{msg.created_at.slice(0, 16).replace('T', ' ')}</span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-stone-700">{copy || msg.template}</p>
    </Card>
  )
}
