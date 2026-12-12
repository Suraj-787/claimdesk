import { useState } from 'react'
import { CLAIM_TYPES, REQUIRED_DOCS, DOC_INFO } from '../api'
import Shell, { Button, Card, Badge } from '../components/Shell'

const PART_TYPES = ['metal', 'plastic', 'paint', 'glass', 'fibreglass', 'labour']

// Neutral options for "what caused it" — sent as declarations.cause.
// The engine decides what it means; the app never warns or judges.
const CAUSES = [
  { id: 'collision', label: 'A collision or impact' },
  { id: 'fire', label: 'Fire' },
  { id: 'flood', label: 'Flood or water damage' },
  { id: 'glass', label: 'Glass only (windshield, windows)' },
  { id: 'mechanical_breakdown', label: 'Mechanical or electrical breakdown' },
  { id: 'wear_and_tear', label: 'Wear and tear' },
  { id: 'other', label: 'Something else' },
]

// Steps: what happened → when → circumstances → garage → documents → estimate.
// All answers live in one `state` object, reported to App.jsx on every change
// so a reload mid-filing resumes exactly where the customer left off.
const BLANK = {
  step: 0, type: '', date: '', description: '', cause: '', licenced: null,
  alcohol: null, commercial: null, garageId: '', docs: [], lines: [],
}

export default function FileClaim({ lookup, savedState, onChange, onPreview, onBack }) {
  const [state, setState] = useState(savedState || BLANK)
  const { step, type, date, description, cause, licenced, alcohol,
          commercial, garageId, docs, lines } = state

  function update(patch) {
    setState((s) => {
      const next = { ...s, ...patch }
      onChange?.(next) // App.jsx persists it (localStorage, try/catch inside)
      return next
    })
  }

  const required = REQUIRED_DOCS[type] || []
  const stepTitles = ['What happened?', 'When did it happen?', 'A few questions we ask everyone', 'Where will it be repaired?', 'Your documents', 'Repair estimate']

  const circumstancesDone = !!cause && licenced !== null && alcohol !== null && commercial !== null
  const canNext = [
    !!type,
    !!date,
    circumstancesDone,
    !!garageId,
    true, // documents are optional to proceed — we tell them what's missing later
    true, // estimate is optional — the garage can add it
  ][step]

  function submitDraft() {
    onPreview({
      policy_no: lookup.policy.policy_no,
      claim_type: type,
      incident_date: date,
      // reported_at is set by the backend (IST) — the customer's phone clock
      // can't be trusted and the rules require one consistent clock.
      garage_id: garageId,
      description: description || 'Filed from the customer app.',
      declarations: {
        driver_had_valid_licence: licenced,
        alcohol_involved: alcohol,
        commercial_use: commercial,
        cause,
      },
      documents_submitted: docs,
      estimate: lines.filter((l) => l.item && l.amount_inr > 0),
    }, state) // second arg: the raw filing state, for persistence
  }

  // The car stays visible on every step so the customer trusts the lookup.
  const carBar = (
    <div className="mb-5 flex items-center gap-3 rounded-xl bg-white border border-stone-200 px-4 py-3">
      <span className="text-xl" aria-hidden>🚗</span>
      <div>
        <p className="text-sm font-medium text-stone-800">{lookup.vehicle.make_model}</p>
        <p className="text-xs text-stone-500">{lookup.vehicle.reg_no}</p>
      </div>
    </div>
  )

  // Shown once when a saved draft is restored.
  const restored = savedState && savedState.step > 0 && (
    <p className="mb-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
      We saved your progress — carry on from where you left off.
    </p>
  )

  return (
    <Shell
      title={stepTitles[step]}
      subtitle={`Step ${step + 1} of 6 — take your time.`}
      footer={
        <div className="mt-8 space-y-3">
          <Button onClick={() => (step === 5 ? submitDraft() : update({ step: step + 1 }))} disabled={!canNext}>
            {step === 5 ? 'See my estimated payout' : 'Next'}
          </Button>
          <Button variant="secondary" onClick={() => (step === 0 ? onBack() : update({ step: step - 1 }))}>
            {step === 0 ? 'Cancel' : 'Back'}
          </Button>
        </div>
      }
    >
      {carBar}
      {restored}

      {step === 0 && (
        <div className="space-y-3">
          <p className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm text-amber-800">
            If anyone is hurt, call 112 first. Your claim can wait.
          </p>
          {CLAIM_TYPES.map((t) => (
            <Card key={t.id} selected={type === t.id} onClick={() => update({ type: t.id })}>
              <p className="font-medium">{t.label}</p>
              <p className="text-sm text-stone-500">{t.hint}</p>
            </Card>
          ))}
        </div>
      )}

      {step === 1 && (
        <div className="space-y-4">
          <label className="block">
            <span className="text-sm font-medium text-stone-700">Date of the incident</span>
            <input
              type="date"
              value={date}
              onChange={(e) => update({ date: e.target.value })}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base focus:border-emerald-600 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-stone-700">In a few words, what happened? <span className="font-normal text-stone-400">(optional)</span></span>
            <textarea
              value={description}
              onChange={(e) => update({ description: e.target.value })}
              rows={3}
              placeholder="e.g. Rear-ended at a signal"
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base focus:border-emerald-600 focus:outline-none"
            />
          </label>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-5">
          <p className="text-sm text-stone-500">We ask everyone these — they just tell us what kind of review your claim needs.</p>
          <div>
            <p className="text-sm font-medium text-stone-700">What caused the damage?</p>
            <div className="mt-2 grid grid-cols-1 gap-2">
              {CAUSES.map((c) => (
                <Card key={c.id} selected={cause === c.id} onClick={() => update({ cause: c.id })}>
                  <p className="text-sm">{c.label}</p>
                </Card>
              ))}
            </div>
          </div>
          {[
            { q: 'Was the driver holding a valid licence?', key: 'licenced' },
            { q: 'Was alcohol or any substance involved?', key: 'alcohol' },
            { q: 'Was the car being used for work, like as a taxi?', key: 'commercial' },
          ].map(({ q, key }) => (
            <div key={key}>
              <p className="text-sm font-medium text-stone-700">{q}</p>
              <div className="mt-2 flex gap-2">
                {[{ label: 'Yes', v: true }, { label: 'No', v: false }].map(({ label, v }) => (
                  <button
                    key={label}
                    onClick={() => update({ [key]: v })}
                    className={`flex-1 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors ${
                      state[key] === v
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-stone-300 bg-white text-stone-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {step === 3 && (
        <div className="space-y-3">
          <p className="text-sm text-stone-500">Garages in {lookup.customer_city} are listed first.</p>
          {lookup.garages.map((g) => (
            <Card key={g.garage_id} selected={garageId === g.garage_id} onClick={() => update({ garageId: g.garage_id })}>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-medium">{g.name}</p>
                  <p className="text-sm text-stone-500">{g.city}</p>
                </div>
                {g.network
                  ? <Badge tone="emerald">Cashless</Badge>
                  : <Badge tone="amber">You pay &amp; get reimbursed</Badge>}
              </div>
            </Card>
          ))}
        </div>
      )}

      {step === 4 && (
        <div className="space-y-3">
          <p className="text-sm text-stone-500">Tick what you have with you right now. Anything missing can follow later.</p>
          {required.map((doc) => (
            <Card key={doc}>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={docs.includes(doc)}
                  onChange={(e) =>
                    update({ docs: e.target.checked ? [...docs, doc] : docs.filter((d) => d !== doc) })}
                  className="mt-1 h-5 w-5 accent-emerald-700"
                />
                <span>
                  <span className="font-medium">{doc.replaceAll('_', ' ')}</span>
                  <span className="block text-sm text-stone-500">{DOC_INFO[doc]?.why}</span>
                </span>
              </label>
            </Card>
          ))}
        </div>
      )}

      {step === 5 && (
        <div className="space-y-4">
          <p className="text-sm text-stone-500">
            If your garage gave you a quote, add the lines here — it makes your estimate more accurate.
            Otherwise skip this; we'll show a preview and your garage can add details later.
          </p>
          {lines.map((line, i) => (
            <Card key={i}>
              <div className="space-y-2">
                <input
                  placeholder="What needs fixing? e.g. Rear bumper"
                  value={line.item}
                  onChange={(e) => update({ lines: lines.map((l, j) => j === i ? { ...l, item: e.target.value } : l) })}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
                <div className="flex gap-2">
                  <select
                    value={line.part_type}
                    onChange={(e) => update({ lines: lines.map((l, j) => j === i ? { ...l, part_type: e.target.value } : l) })}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  >
                    {PART_TYPES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <input
                    type="number"
                    placeholder="Cost ₹"
                    value={line.amount_inr || ''}
                    onChange={(e) => update({ lines: lines.map((l, j) => j === i ? { ...l, amount_inr: Number(e.target.value) } : l) })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>
            </Card>
          ))}
          <Button variant="secondary" onClick={() => update({ lines: [...lines, { item: '', part_type: 'plastic', amount_inr: 0 }] })}>
            + Add a repair line
          </Button>
          {lines.length === 0 && (
            <p className="text-sm text-stone-400">My garage will add these later.</p>
          )}
        </div>
      )}
    </Shell>
  )
}
