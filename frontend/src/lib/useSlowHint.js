import { useEffect, useState } from 'react'

// True once something has been loading for a few seconds. The free Render
// server sleeps when idle and takes up to a minute to wake, so after a short
// wait we tell the user why it's slow instead of leaving them guessing.
export function useSlowHint(loading, delay = 4000) {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!loading) {
      setSlow(false)
      return
    }
    const timer = setTimeout(() => setSlow(true), delay)
    return () => clearTimeout(timer)
  }, [loading, delay])
  return slow
}
