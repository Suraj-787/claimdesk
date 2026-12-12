import { useState } from 'react'
import { CLAIM_TYPES, REQUIRED_DOCS, DOC_INFO } from '../api'
import Shell, { Button, Card, Badge } from '../components/Shell'

const PART_TYPES = ['metal', 'plastic', 'paint', 'glass', 'fibreglass', 'labour']

// Screen 2: file the claim, one small step at a time.
// Steps: what happened → when → garage → documents → estimate (optional).
export default function FileClaim({ lookup, onPreview }) {
  const [step, setStep] = useState(0)
  const [type, setType] = useState('')
  const [date, setDate] = useState('')
  const [description, setDescription] = useState('')
  const [garageId, setGarageId] = useState('')
  const [docs, setDocs] = useState([]) // documents the customer HAS
  const [lines, setLines] = useState([]) // repair estimate, optional

  const required = REQUIRED_DOCS[type] || []
  const stepTitles = ['What happened?', 'When did it happen?', 'Where will it be repaired?', 'Your documents', 'Repair estimate']

  const canNext = [
    !!type,
    !!date,
    !!garageId,
    true, // documents are optional to proceed — we tell them what's missing later
    true, // estimate is optional — the garage can add it
  ][step]

  function submitDraft() {
    onPreview({
      policy_no: lookup.policy.policy_no,
      claim_type: type,
      incident_date: date,
      reported_at: new Date().toISOString().slice(0, 19),
      garage_id: garageId,
      description: description || 'Filed from the customer app.',
      declarations: {
        driver_had_valid_licence: true,
        alcohol_involved: false,
        commercial_use: false,
        cause: type === 'theft' ? 'theft' : type === 'flood' ? 'flood' : type === 'glass' ? 'glass' : 'collision',
      },
      documents_submitted: docs,
      estimate: lines.filter((l) => l.item && l.amount_inr > 0),
    })
  }

  return (
    <Shell
      title={stepTitles[step]}
      subtitle={`Step ${step + 1} of 5 — take your time.`}
      footer={
        <div className="mt-8 space-y-3">
          <Button onClick={() => (step === 4 ? submitDraft() : setStep(step + 1))} disabled={!canNext}>
            {step === 4 ? 'See my estimated payout' : 'Next'}
          </Button>
          {step > 0 && (
            <Button variant="secondary" onClick={() => setStep(step - 1)}>Back</Button>
          )}
        </div>
      }
    >
      {step === 0 && (
        <div className="space-y-3">
          {CLAIM_TYPES.map((t) => (
            <Card key={t.id} selected={type === t.id} onClick={() => setType(t.id)}>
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
              onChange={(e) => setDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base focus:border-emerald-600 focus:outline-none"
            />
          </label>
          <label className="block">
            <span className="text-sm font-medium text-stone-700">In a few words, what happened? <span className="font-normal text-stone-400">(optional)</span></span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              placeholder="e.g. Rear-ended at a signal"
              className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base focus:border-emerald-600 focus:outline-none"
            />
          </label>
        </div>
      )}

      {step === 2 && (
        <div className="space-y-3">
          <p className="text-sm text-stone-500">Garages in {lookup.customer_city} are listed first.</p>
          {lookup.garages.map((g) => (
            <Card key={g.garage_id} selected={garageId === g.garage_id} onClick={() => setGarageId(g.garage_id)}>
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

      {step === 3 && (
        <div className="space-y-3">
          <p className="text-sm text-stone-500">Tick what you have with you right now. Anything missing can follow later.</p>
          {required.map((doc) => (
            <Card key={doc}>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={docs.includes(doc)}
                  onChange={(e) =>
                    setDocs(e.target.checked ? [...docs, doc] : docs.filter((d) => d !== doc))}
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

      {step === 4 && (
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
                  onChange={(e) => setLines(lines.map((l, j) => j === i ? { ...l, item: e.target.value } : l))}
                  className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
                <div className="flex gap-2">
                  <select
                    value={line.part_type}
                    onChange={(e) => setLines(lines.map((l, j) => j === i ? { ...l, part_type: e.target.value } : l))}
                    className="rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  >
                    {PART_TYPES.map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <input
                    type="number"
                    placeholder="Cost ₹"
                    value={line.amount_inr || ''}
                    onChange={(e) => setLines(lines.map((l, j) => j === i ? { ...l, amount_inr: Number(e.target.value) } : l))}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                  />
                </div>
              </div>
            </Card>
          ))}
          <Button variant="secondary" onClick={() => setLines([...lines, { item: '', part_type: 'plastic', amount_inr: 0 }])}>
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
