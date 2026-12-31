import type { EmbedLink, EmbedPlatform, RepeatRule } from '../types'
import { sanitizeHttpUrl } from './security'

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
  if (/^(javascript|vbscript|data|file|ftp):/i.test(url)) return null
  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`
  }
  const safeUrl = sanitizeHttpUrl(url)
  if (!safeUrl) return null
  url = safeUrl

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

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function addMonthsClamped(base: Date, monthsToAdd: number): Date {
  const desiredDay = base.getDate()
  const next = new Date(base)
  next.setDate(1)
  next.setMonth(next.getMonth() + monthsToAdd)
  const lastDay = new Date(next.getFullYear(), next.getMonth() + 1, 0).getDate()
  next.setDate(Math.min(desiredDay, lastDay))
  return next
}

function addYearsClamped(base: Date, yearsToAdd: number): Date {
  const desiredMonth = base.getMonth()
  const desiredDay = base.getDate()
  const next = new Date(base)
  next.setDate(1)
  next.setFullYear(next.getFullYear() + yearsToAdd)
  next.setMonth(desiredMonth)
  const lastDay = new Date(next.getFullYear(), desiredMonth + 1, 0).getDate()
  next.setDate(Math.min(desiredDay, lastDay))
  return next
}

function startOfLocalDay(d: Date): number {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
}

export function formatRepeatLabel(repeat?: RepeatRule | null): string | null {
  if (!repeat || repeat.frequency === 'none') return null
  switch (repeat.frequency) {
    case 'hourly':
      return 'Every Hour'
    case 'daily':
      return 'Every Day'
    case 'weekdays':
      return 'Weekdays'
    case 'weekly':
      return 'Every Week'
    case 'monthly':
      return 'Every Month'
    case 'yearly':
      return 'Every Year'
    case 'custom': {
      const interval = Math.max(1, Math.min(365, Math.floor(repeat.interval ?? 1)))
      const unit = repeat.unit ?? 'day'
      const unitWord = interval === 1 ? unit : `${unit}s`
      const base = `Every ${interval} ${unitWord[0].toUpperCase()}${unitWord.slice(1)}`
      if (unit === 'week' && repeat.weekdays && repeat.weekdays.length > 0) {
        const sorted = Array.from(new Set(repeat.weekdays))
          .filter((d) => d >= 0 && d <= 6)
          .sort((a, b) => a - b)
        if (sorted.length > 0 && sorted.length < 7) {
          return `${base} (${sorted.map((d) => WEEKDAY_SHORT[d]).join(', ')})`
        }
      }
      return base
    }
  }
}

/**
 * Given a moment's anchor targetDate and optional repeat rule,
 * returns the next upcoming occurrence ISO string (>= nowMs).
 * When repeat is none/absent, returns targetIso unchanged.
 */
export function getEffectiveTargetDate(
  targetIso: string,
  nowMs: number,
  repeat?: RepeatRule | null,
): string {
  if (!repeat || repeat.frequency === 'none') return targetIso
  const base = new Date(targetIso)
  const baseMs = base.getTime()
  if (Number.isNaN(baseMs) || baseMs >= nowMs) return targetIso

  const freq = repeat.frequency
  const interval = Math.max(1, Math.min(365, Math.floor(repeat.interval ?? 1)))
  const unit = freq === 'custom' ? repeat.unit ?? 'day' : null

  // Hourly
  if (freq === 'hourly' || (freq === 'custom' && unit === 'hour')) {
    const stepMs = (freq === 'hourly' ? 1 : interval) * 3_600_000
    const steps = Math.ceil((nowMs - baseMs) / stepMs)
    return new Date(baseMs + steps * stepMs).toISOString()
  }

  // Daily
  if (freq === 'daily' || (freq === 'custom' && unit === 'day')) {
    const stepDays = freq === 'daily' ? 1 : interval
    const approxSteps = Math.max(0, Math.floor((nowMs - baseMs) / (stepDays * 86_400_000)) - 1)
    const candidate = new Date(base)
    candidate.setDate(candidate.getDate() + approxSteps * stepDays)
    for (let i = 0; i < 8 && candidate.getTime() < nowMs; i++) {
      candidate.setDate(candidate.getDate() + stepDays)
    }
    return candidate.toISOString()
  }

  // Weekdays (Mon–Fri)
  if (freq === 'weekdays') {
    const nowDate = new Date(nowMs)
    const candidate = new Date(
      nowDate.getFullYear(),
      nowDate.getMonth(),
      nowDate.getDate(),
      base.getHours(),
      base.getMinutes(),
      base.getSeconds(),
      0,
    )
    if (candidate.getTime() < baseMs) candidate.setTime(baseMs)
    for (let i = 0; i < 10; i++) {
      const dow = candidate.getDay()
      if (candidate.getTime() >= nowMs && dow >= 1 && dow <= 5) {
        return candidate.toISOString()
      }
      candidate.setDate(candidate.getDate() + 1)
    }
    return candidate.toISOString()
  }

  // Weekly / Custom Weekly
  if (freq === 'weekly' || (freq === 'custom' && unit === 'week')) {
    const stepWeeks = freq === 'weekly' ? 1 : interval
    const wdays =
      freq === 'custom' && repeat.weekdays && repeat.weekdays.length > 0
        ? Array.from(new Set(repeat.weekdays)).filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b)
        : null

    if (!wdays || wdays.length === 0) {
      const stepDays = stepWeeks * 7
      const approxSteps = Math.max(0, Math.floor((nowMs - baseMs) / (stepDays * 86_400_000)) - 1)
      const candidate = new Date(base)
      candidate.setDate(candidate.getDate() + approxSteps * stepDays)
      for (let i = 0; i < 8 && candidate.getTime() < nowMs; i++) {
        candidate.setDate(candidate.getDate() + stepDays)
      }
      return candidate.toISOString()
    }

    // Align to week boundary of the base date (Sunday start)
    const baseWeekStart = new Date(base.getFullYear(), base.getMonth(), base.getDate() - base.getDay())
    const nowDate = new Date(nowMs)
    const nowDayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate())
    const weeksDiff = Math.max(
      0,
      Math.floor((nowDayStart.getTime() - baseWeekStart.getTime()) / (7 * 86_400_000)),
    )
    const startBlock = Math.max(0, Math.floor(weeksDiff / stepWeeks) - 1)

    for (let block = startBlock; block < startBlock + 6; block++) {
      for (const dow of wdays) {
        const c = new Date(
          baseWeekStart.getFullYear(),
          baseWeekStart.getMonth(),
          baseWeekStart.getDate() + block * stepWeeks * 7 + dow,
          base.getHours(),
          base.getMinutes(),
          base.getSeconds(),
          0,
        )
        if (c.getTime() >= baseMs && c.getTime() >= nowMs) {
          return c.toISOString()
        }
      }
    }
    return targetIso
  }

  // Monthly / Custom Monthly
  if (freq === 'monthly' || (freq === 'custom' && unit === 'month')) {
    const stepMonths = freq === 'monthly' ? 1 : interval
    const nowDate = new Date(nowMs)
    const rawDiff =
      (nowDate.getFullYear() - base.getFullYear()) * 12 + (nowDate.getMonth() - base.getMonth())
    let n = Math.max(0, Math.floor(rawDiff / stepMonths) - 1)
    for (let i = 0; i < 8; i++) {
      const c = addMonthsClamped(base, (n + i) * stepMonths)
      if (c.getTime() >= nowMs) return c.toISOString()
    }
    return addMonthsClamped(base, (n + 1) * stepMonths).toISOString()
  }

  // Yearly / Custom Yearly
  if (freq === 'yearly' || (freq === 'custom' && unit === 'year')) {
    const stepYears = freq === 'yearly' ? 1 : interval
    const nowDate = new Date(nowMs)
    const rawDiff = nowDate.getFullYear() - base.getFullYear()
    const n = Math.max(0, Math.floor(rawDiff / stepYears) - 1)
    for (let i = 0; i < 8; i++) {
      const c = addYearsClamped(base, (n + i) * stepYears)
      if (c.getTime() >= nowMs) return c.toISOString()
    }
    return addYearsClamped(base, (n + 1) * stepYears).toISOString()
  }

  return targetIso
}

/** Check whether a moment (including recurring ones) occurs on a given local calendar day */
export function doesMomentOccurOnDay(
  targetIso: string,
  year: number,
  month: number,
  day: number,
  repeat?: RepeatRule | null,
): boolean {
  const base = new Date(targetIso)
  if (Number.isNaN(base.getTime())) return false
  const baseDayMs = startOfLocalDay(base)
  const cell = new Date(year, month, day)
  const cellMs = cell.getTime()

  // Always match the exact anchor date
  if (cellMs === baseDayMs) return true
  if (!repeat || repeat.frequency === 'none') return false
  if (cellMs < baseDayMs) return false

  const diffDays = Math.round((cellMs - baseDayMs) / 86_400_000)
  const freq = repeat.frequency
  const interval = Math.max(1, Math.min(365, Math.floor(repeat.interval ?? 1)))
  const unit = freq === 'custom' ? repeat.unit ?? 'day' : null

  if (freq === 'hourly' || (freq === 'custom' && unit === 'hour')) {
    // Show on every day once started
    return true
  }
  if (freq === 'daily') return true
  if (freq === 'custom' && unit === 'day') return diffDays % interval === 0
  if (freq === 'weekdays') {
    const dow = cell.getDay()
    return dow >= 1 && dow <= 5
  }
  if (freq === 'weekly') return diffDays % 7 === 0
  if (freq === 'custom' && unit === 'week') {
    const baseWeekStart = new Date(base.getFullYear(), base.getMonth(), base.getDate() - base.getDay()).getTime()
    const cellWeekStart = new Date(year, month, day - cell.getDay()).getTime()
    const weekIndex = Math.round((cellWeekStart - baseWeekStart) / (7 * 86_400_000))
    if (weekIndex < 0 || weekIndex % interval !== 0) return false
    if (repeat.weekdays && repeat.weekdays.length > 0) {
      return repeat.weekdays.includes(cell.getDay())
    }
    return cell.getDay() === base.getDay()
  }
  if (freq === 'monthly' || (freq === 'custom' && unit === 'month')) {
    const stepMonths = freq === 'monthly' ? 1 : interval
    const mDiff = (year - base.getFullYear()) * 12 + (month - base.getMonth())
    if (mDiff < 0 || mDiff % stepMonths !== 0) return false
    const lastDay = new Date(year, month + 1, 0).getDate()
    return day === Math.min(base.getDate(), lastDay)
  }
  if (freq === 'yearly' || (freq === 'custom' && unit === 'year')) {
    const stepYears = freq === 'yearly' ? 1 : interval
    const yDiff = year - base.getFullYear()
    if (yDiff < 0 || yDiff % stepYears !== 0) return false
    if (month !== base.getMonth()) return false
    const lastDay = new Date(year, month + 1, 0).getDate()
    return day === Math.min(base.getDate(), lastDay)
  }
  return false
}
