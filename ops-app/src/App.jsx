import { useEffect, useState } from 'react'
import { api } from './api'
import Queue from './screens/Queue'
import ClaimDetail from './screens/ClaimDetail'

// Two views only: the queue and one claim. The officer is on claim #200
// of the day — no decoration, no customer-facing words anywhere.
export default function App() {
  const [claims, setClaims] = useState(null)
  const [openId, setOpenId] = useState(null)
  const [slaResult, setSlaResult] = useState(null)

  async function refresh() {
    setClaims((await api.claims()).claims)
  }
  useEffect(() => { refresh() }, [])

  async function openClaim(id) {
    setOpenId('loading')
    setOpenId(await api.claim(id))
  }

  async function handleRunSla() {
    const data = await api.runSla()
    setSlaResult(data.actions)
    refresh()
  }

  if (openId && openId !== 'loading')
    return <ClaimDetail claim={openId} onBack={() => { setOpenId(null); refresh() }} onChanged={() => openClaim(openId.claim_id)} />

  return (
    <Queue
      claims={claims}
      onOpen={openClaim}
      onRunSla={handleRunSla}
      slaResult={slaResult}
      onDismissSla={() => setSlaResult(null)}
    />
  )
}
