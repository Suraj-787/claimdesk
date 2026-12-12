import { useState } from 'react'
import { api } from './api'
import { loadSession, saveSession, clearSession } from './storage'
import Lookup from './screens/Lookup'
import Home from './screens/Home'
import FileClaim from './screens/FileClaim'
import Preview from './screens/Preview'
import Track from './screens/Track'

// One screen at a time: find → home → file → preview → track.
// The whole position (screen, looked-up policy, half-finished filing draft)
// is saved to localStorage as it changes, so a reload mid-filing resumes
// instead of restarting — a stressed customer shouldn't retype everything.
export default function App() {
  const saved = loadSession()
  const [screen, setScreen] = useState(saved?.screen || 'lookup')
  const [lookup, setLookup] = useState(saved?.lookup || null)
  const [claimId, setClaimId] = useState(saved?.claimId || null)
  const [fileState, setFileState] = useState(saved?.fileState || null) // step + answers

  function persist(next) {
    // Merge into one session object; every change overwrites the last.
    saveSession({
      screen: next.screen ?? screen,
      lookup: next.lookup ?? lookup,
      claimId: next.claimId ?? claimId,
      fileState: 'fileState' in next ? next.fileState : fileState,
    })
  }

  function go(next) {
    setScreen(next.screen)
    if ('lookup' in next) setLookup(next.lookup)
    if ('claimId' in next) setClaimId(next.claimId)
    if ('fileState' in next) setFileState(next.fileState)
    persist(next)
  }

  if (screen === 'lookup')
    return (
      <Lookup
        onFound={(data) => {
          const fileState = null // fresh lookup = fresh filing draft
          // Returning customers with claims get a home screen; a customer
          // with no claims goes straight into filing (nothing to track).
          go({ screen: data.myClaims?.length ? 'home' : 'file', lookup: data, fileState })
        }}
      />
    )

  if (screen === 'home')
    return (
      <Home
        lookup={lookup}
        onTrack={(id) => go({ screen: 'track', claimId: id })}
        onFile={() => go({ screen: 'file', fileState: null })}
      />
    )

  if (screen === 'file')
    return (
      <FileClaim
        lookup={lookup}
        savedState={fileState}
        onChange={(s) => persist({ fileState: s })}
        onBack={() => go({ screen: lookup?.myClaims?.length ? 'home' : 'lookup' })}
        onPreview={(draft, state) => {
          // Draft persists until submit clears it — a reload on the preview
          // screen also comes back here.
          go({ screen: 'preview', fileState: { ...state, draft } })
        }}
      />
    )

  if (screen === 'preview')
    return (
      <Preview
        lookup={lookup}
        draft={fileState?.draft}
        onSubmitted={(id) => {
          clearSession() // claim is lodged; nothing left to resume
          setFileState(null)
          setClaimId(id)
          setScreen('track')
        }}
        onBack={() => go({ screen: 'file' })}
      />
    )

  return (
    <Track
      claimId={claimId}
      lookup={lookup}
      onHome={() => go({ screen: 'lookup' })}
    />
  )
}
