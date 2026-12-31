import { useMemo } from 'react'

/**
 * Optional, non-blocking dynamic user-email SVG background watermark overlay.
 * Uses `pointer-events-none` so it never intercepts clicks, scrolls, or taps.
 * Enabled via Settings → Privacy Watermark when viewing sensitive workspaces.
 */
export function SecurityWatermark({
  email,
  enabled,
}: {
  email?: string | null
  enabled: boolean
}) {
  const patternDataUrl = useMemo(() => {
    if (!enabled || !email) return null
    const safeText = `${email.slice(0, 48)} • DAY`.replace(/[<>&"']/g, '')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180"><text x="50%" y="50%" fill="rgba(148,163,184,0.11)" font-family="sans-serif" font-size="13" font-weight="600" text-anchor="middle" dominant-baseline="middle" transform="rotate(-24 160 90)">${safeText}</text></svg>`
    return `data:image/svg+xml,${encodeURIComponent(svg)}`
  }, [email, enabled])

  if (!patternDataUrl) return null

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[45] select-none"
      style={{
        backgroundImage: `url("${patternDataUrl}")`,
        backgroundRepeat: 'repeat',
      }}
    />
  )
}
