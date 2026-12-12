import { useEffect, useState } from 'react'
import { api, inr } from '../api'
import Shell, { Button, Card, Error, Badge } from '../components/Shell'

// Screen 3: the payout preview — "know before you claim".
// Line by line in plain words, then the honest NCB comparison.
export default function Preview({ lookup, onSubmitted, onBack }) {
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const draft = lookup.draft

  useEffect(() => {
    api.preview(draft).then(setResult).catch((e) => setError(e.message))
  }, [draft])

  async function submit() {
    setBusy(true)
    setError('')
    try {
      const saved = await api.submit(draft)
      onSubmitted(saved.claim_id)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (error) return <Shell title="Something went wrong" footer={<Button onClick={onBack}>Go back</Button>}><Error message={error} /></Shell>
  if (!result) return <Shell title="Working out your estimate…"><p className="text-sm text-stone-500">One moment.</p></Shell>

  const d = result.decision
  const ncb = d.ncb_at_stake_inr
  const payout = result.estimated_payable_inr
  const ncbWarning = ncb > 0 && payout < ncb

  return (
    <Shell
      title="Your estimated payout"
      subtitle="This is an estimate before you submit — the final amount is confirmed after the garage's full estimate and our review."
      footer={
        <div className="mt-8 space-y-3">
          <Button onClick={submit} disabled={busy}>{busy ? 'Submitting…' : 'Submit my claim'}</Button>
          <Button variant="secondary" onClick={onBack}>Go back and edit</Button>
        </div>
      }
    >
      <div className="space-y-4">
        {result.status === 'REJECT_RECOMMENDED' ? (
          <Card>
            <p className="font-medium text-rose-700">This claim may not be payable</p>
            <p className="mt-1 text-sm text-stone-600">{plainReason(result.reason)}</p>
            <p className="mt-2 text-sm text-stone-500">You can still submit it — a senior officer reviews every rejection before anything is decided.</p>
          </Card>
        ) : (
          <Card>
            <p className="text-sm text-stone-500">We estimate you'd receive</p>
            <p className="text-3xl font-semibold text-emerald-800">{inr(payout)}</p>
            <div className="mt-4 space-y-2 border-t border-stone-100 pt-4">
              {d.payout_breakdown.map((line) => (
                <div key={line.item} className="flex justify-between text-sm">
                  <span className="text-stone-600">
                    {line.item}: {inr(line.amount_inr)}
                    {line.dep_percent > 0 && ` − ${line.dep_percent}% ${line.part_type} depreciation`}
                    {' = '}
                    <span className="font-medium text-stone-800">{inr(Math.round(line.after_dep_inr))}</span>
                  </span>
                </div>
              ))}
              {d.payout_basis.startsWith('theft') && (
                <div className="text-sm text-stone-600">Theft: settled at the car's insured value (IDV {inr(lookup.policy.idv_inr)})</div>
              )}
              <div className="flex justify-between text-sm text-stone-600">
                <span>Compulsory deductible (you pay this part)</span>
                <span>− {inr(d.deductible_inr)}</span>
              </div>
            </div>
          </Card>
        )}

        {ncbWarning && (
          <Card>
            <div className="flex items-center gap-2">
              <Badge tone="amber">Think it over</Badge>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-stone-700">
              Claiming now would <strong>cost you your {inr(ncb)} no-claim discount</strong> at renewal —
              more than this claim pays out ({inr(payout)}). Many customers in this situation pay for
              small repairs themselves and keep their discount. It's your choice; we'll proceed either way.
            </p>
          </Card>
        )}

        {result.missing_documents.length > 0 && (
          <Card>
            <p className="font-medium">Still needed from you</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-stone-600">
              {result.missing_documents.map((doc) => (
                <li key={doc}>{doc.replaceAll('_', ' ').toLowerCase()}</li>
              ))}
            </ul>
            <p className="mt-2 text-sm text-stone-500">You can send these after submitting — your claim is already lodged.</p>
          </Card>
        )}

        <p className="px-1 text-xs leading-relaxed text-stone-400">
          Estimate based on the details you entered and your policy's terms (IDV {inr(lookup.policy.idv_inr)}
          {lookup.policy.zero_dep_addon ? ', zero-depreciation add-on' : ''}).
        </p>
      </div>
    </Shell>
  )
}

// The engine's reason is written for ops; translate to calm customer words.
function plainReason(reason) {
  if (reason.startsWith('R1')) return 'The incident date falls outside your policy period.'
  if (reason.startsWith('R2')) return 'What happened falls under the policy\'s exclusions (for example mechanical breakdown, or no valid licence).'
  return 'Please check the details and try again, or call our helpline.'
}
