import { useState } from 'react'
import { api } from './api'
import Lookup from './screens/Lookup'
import Home from './screens/Home'
import FileClaim from './screens/FileClaim'
import Preview from './screens/Preview'
import Track from './screens/Track'

// One screen at a time. The stressed customer should never see more than
// one decision on screen: find → home → file → preview → track.
export default function App() {
  const [screen, setScreen] = useState('lookup')
  const [lookup, setLookup] = useState(null) // policy + vehicle + garages
  const [claimId, setClaimId] = useState(null)

  if (screen === 'lookup')
    return (
      <Lookup
        onFound={(data) => {
          // Returning customers with claims get a home screen; a customer
          // with no claims goes straight into filing (nothing to track).
          if (data.myClaims?.length) setScreen('home')
          else setScreen('file')
          setLookup(data)
        }}
        onTrack={(id) => { setClaimId(id); setScreen('track') }}
      />
    )

  if (screen === 'home')
    return (
      <Home
        lookup={lookup}
        onTrack={(id) => { setClaimId(id); setScreen('track') }}
        onFile={() => setScreen('file')}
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
