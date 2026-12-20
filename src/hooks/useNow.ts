import { useEffect, useState } from 'react'

/** Shared 1-second ticking timestamp hook for crisp live counters */
export function useNow(): number {
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const id = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)
    return () => window.clearInterval(id)
  }, [])

  return now
}
