import type { EmbedLink, EmbedPlatform } from '../types'

export type TimeStatus = 'future' | 'past' | 'now'

export interface TimeBreakdown {
  status: TimeStatus
  diffMs: number
  absMs: number
  days: number
  hours: number
  minutes: number
  seconds: number
  /** Calendar-aware breakdown */
  years: number
  months: number
  remDays: number
  /** Total equivalents */
  totalWeeks: number
  totalHours: number
  totalMinutes: number
  totalSeconds: number
  /** Progress 0..100 when startDate is provided */
  progressPct: number | null
}

export function calculateTimeDiff(targetIso: string, nowMs: number, startIso?: string): TimeBreakdown {
  const targetMs = new Date(targetIso).getTime()
  const rawDiff = targetMs - nowMs
  const absMs = Math.abs(rawDiff)

  let status: TimeStatus = 'now'
  if (rawDiff >= 1000) status = 'future'
  else if (rawDiff <= -1000) status = 'past'

  const totalSeconds = Math.floor(absMs / 1000)
  const seconds = totalSeconds % 60
  const totalMinutes = Math.floor(totalSeconds / 60)
  const minutes = totalMinutes % 60
  const totalHours = Math.floor(totalMinutes / 60)
  const hours = totalHours % 24
  const days = Math.floor(totalHours / 24)
  const totalWeeks = Math.floor(days / 7)

  // Calendar-aware years / months / remaining days
  const startCal = new Date(rawDiff >= 0 ? nowMs : targetMs)
  const endCal = new Date(rawDiff >= 0 ? targetMs : nowMs)

  let years = endCal.getFullYear() - startCal.getFullYear()
  let months = endCal.getMonth() - startCal.getMonth()
  let remDays = endCal.getDate() - startCal.getDate()

  if (remDays < 0) {
    months -= 1
    const prevMonth = new Date(endCal.getFullYear(), endCal.getMonth(), 0)
    remDays += prevMonth.getDate()
  }
  if (months < 0) {
    years -= 1
    months += 12
  }
  if (years < 0) {
    years = 0
    months = 0
    remDays = days
  }

  // Optional progress percentage
  let progressPct: number | null = null
  if (startIso) {
    const startMs = new Date(startIso).getTime()
    const totalSpan = targetMs - startMs
    if (Number.isFinite(startMs) && totalSpan > 0) {
      progressPct = Math.max(0, Math.min(100, ((nowMs - startMs) / totalSpan) * 100))
    }
  }

  return {
    status,
    diffMs: rawDiff,
    absMs,
    days,
    hours,
    minutes,
    seconds,
    years,
    months,
    remDays,
    totalWeeks,
    totalHours,
    totalMinutes,
    totalSeconds,
    progressPct,
  }
}

export function pad2(n: number): string {
  return String(Math.floor(n)).padStart(2, '0')
}

export function formatReadableDate(iso: string, includeTime = true): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'Invalid date'
  const datePart = d.toLocaleDateString(undefined, {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
  if (!includeTime) return datePart
  const timePart = d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  })
  return `${datePart} • ${timePart}`
}

export function toDateTimeLocalValue(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const yyyy = d.getFullYear()
  const mm = pad2(d.getMonth() + 1)
  const dd = pad2(d.getDate())
  const hh = pad2(d.getHours())
  const min = pad2(d.getMinutes())
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`
}

export function toDateOnlyLocalValue(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

export function isSameLocalDay(iso: string, nowMs: number): boolean {
  const a = new Date(iso)
  const b = new Date(nowMs)
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

export function formatSummaryLine(b: TimeBreakdown): string {
  const core = `${b.days.toLocaleString()}d ${pad2(b.hours)}h ${pad2(b.minutes)}m ${pad2(b.seconds)}s`
  if (b.status === 'future') return `${core} left`
  if (b.status === 'past') return `${core} ago`
  return 'Happening right now!'
}

export function extractYouTubeId(url: string): string | null {
  try {
    const u = new URL(url.trim())
    const host = u.hostname.replace(/^www\./, '').toLowerCase()
    if (host === 'youtu.be') {
      const id = u.pathname.slice(1).split('/')[0]
      return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null
    }
    if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'music.youtube.com') {
      if (u.pathname === '/watch') {
        const v = u.searchParams.get('v')
        return v && /^[a-zA-Z0-9_-]{11}$/.test(v) ? v : null
      }
      const match = u.pathname.match(/^\/(embed|shorts|live|v)\/([a-zA-Z0-9_-]{11})/)
      if (match) return match[2]
    }
    return null
  } catch {
    return null
  }
}

export function extractVimeoId(url: string): string | null {
  try {
    const u = new URL(url.trim())
    const host = u.hostname.replace(/^www\./, '').toLowerCase()
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const match = u.pathname.match(/\/(?:video\/)?(\d{6,12})/)
      return match ? match[1] : null
    }
    return null
  } catch {
    return null
  }
}

export function getDomainLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

export function parseEmbedLink(rawUrl: string, customTitle?: string): EmbedLink | null {
  let url = rawUrl.trim()
  if (!url) return null
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`
  }
  try {
    new URL(url)
  } catch {
    return null
  }

  const ytId = extractYouTubeId(url)
  if (ytId) {
    return {
      id: crypto.randomUUID(),
      url,
      platform: 'youtube',
      embedId: ytId,
      title: customTitle?.trim() || 'YouTube Video',
      subtitle: 'youtube.com',
      thumbnailUrl: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
    }
  }

  const vimeoId = extractVimeoId(url)
  if (vimeoId) {
    return {
      id: crypto.randomUUID(),
      url,
      platform: 'vimeo',
      embedId: vimeoId,
      title: customTitle?.trim() || 'Vimeo Video',
      subtitle: 'vimeo.com',
    }
  }

  const domain = getDomainLabel(url)
  const platform: EmbedPlatform = 'link'
  return {
    id: crypto.randomUUID(),
    url,
    platform,
    title: customTitle?.trim() || domain,
    subtitle: domain,
    thumbnailUrl: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`,
  }
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
