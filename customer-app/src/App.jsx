import { useState } from 'react'
import { api } from './api'
import Lookup from './screens/Lookup'
import FileClaim from './screens/FileClaim'
import Preview from './screens/Preview'
import Track from './screens/Track'

// One screen at a time. The stressed customer should never see more than
// one decision on screen: find → file → preview → track.
export default function App() {
  const [screen, setScreen] = useState('lookup')
  const [lookup, setLookup] = useState(null) // policy + vehicle + garages
  const [claimId, setClaimId] = useState(null)

  if (screen === 'lookup')
    return (
      <Lookup
        onFound={(data) => { setLookup(data); setScreen('file') }}
        onTrack={(id) => { setClaimId(id); setScreen('track') }}
      />
    )

  if (screen === 'file')
    return (
      <FileClaim
        lookup={lookup}
        onPreview={(draft) => { setLookup({ ...lookup, draft }); setScreen('preview') }}
      />
    )

  if (screen === 'preview')
    return (
      <Preview
        lookup={lookup}
        onSubmitted={(id) => { setClaimId(id); setScreen('track') }}
        onBack={() => setScreen('file')}
      />
    )

  return (
    <Track
      claimId={claimId}
      lookup={lookup}
      onHome={() => setScreen('lookup')}
    />
  )
}
