import { useState } from 'react'
import { api } from '../api'
import Shell, { Button, Card, Error } from '../components/Shell'

// Screen 1: prove who you are. Policy number + car registration.
// Returning customers can jump straight to an existing claim.
export default function Lookup({ onFound, onTrack }) {
  const [policyNo, setPolicyNo] = useState('')
  const [regNo, setRegNo] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [myClaims, setMyClaims] = useState(null)

  async function find() {
    setBusy(true)
    setError('')
    try {
      const data = await api.lookup(policyNo, regNo)
      const mine = await api.myClaims(data.policy.policy_no)
      data.myClaims = mine.claims // the home screen lists these, newest first
      setMyClaims(mine.claims)
      onFound(data)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function trackExisting(id) {
    setBusy(true)
    try {
      await api.lookup(policyNo, regNo) // still verify identity first
      onTrack(id)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Shell
      title="Let's take a look at your policy"
      subtitle="No rush — grab your policy papers or the email from SureDrive. Both details are there."
    >
      <div className="space-y-4">
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Policy number</span>
          <input
            value={policyNo}
            onChange={(e) => setPolicyNo(e.target.value)}
            placeholder="e.g. MP-1001"
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base focus:border-emerald-600 focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="text-sm font-medium text-stone-700">Car registration</span>
          <input
            value={regNo}
            onChange={(e) => setRegNo(e.target.value)}
            placeholder="e.g. KA-01-AB-1234"
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-4 py-3 text-base focus:border-emerald-600 focus:outline-none"
          />
        </label>
        <Error message={error} />
        <Button onClick={find} disabled={busy || !policyNo || !regNo}>
          {busy ? 'Checking…' : 'Continue'}
        </Button>
      </div>

      {myClaims && myClaims.length > 0 && (
        <div className="mt-8">
          <p className="text-sm font-medium text-stone-700">Your claims on this policy</p>
          <div className="mt-2 space-y-2">
            {myClaims.map((c) => (
              <Card key={c.claim_id} onClick={() => trackExisting(c.claim_id)}>
                <p className="font-medium">{c.claim_id} · {c.claim_type}</p>
                <p className="text-sm text-stone-500">{c.incident_date}</p>
              </Card>
            ))}
          </div>
        </div>
      )}
    </Shell>
  )
}
