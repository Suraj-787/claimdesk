import { api, STATUS_COPY } from '../api'
import Shell, { Button, Card } from '../components/Shell'

// After lookup: a small home screen. Returning customers go to their
// existing claim; everyone else goes straight into filing.
export default function Home({ lookup, onTrack, onFile }) {
  const claims = lookup.myClaims || []
  const newest = [...claims].sort((a, b) => b.reported_at.localeCompare(a.reported_at))

  return (
    <Shell
      title={`Hello, ${lookup.policy.holder_first_name}`}
      subtitle={`${lookup.vehicle.make_model} · ${lookup.vehicle.reg_no}`}
      footer={<Button onClick={onFile}>File a new claim</Button>}
    >
      <div>
        <p className="text-sm font-medium text-stone-700">Your claims</p>
        <div className="mt-2 space-y-2">
          {newest.map((c) => (
            <Card key={c.claim_id} onClick={() => onTrack(c.claim_id)}>
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-medium">{c.claim_id} · <span className="capitalize">{c.claim_type}</span></p>
                  <p className="text-sm text-stone-500">{c.incident_date}</p>
                </div>
                <span className="text-sm font-medium text-emerald-800">
                  {(STATUS_COPY[c.status] || { now: c.status }).now}
                </span>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </Shell>
  )
}
