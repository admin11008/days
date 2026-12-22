import type { MomentItem, NotificationPrefs, ReminderOffset } from '../types'
import { formatReadableDate, getEffectiveTargetDate } from './timeUtils'

export const REMINDER_PRESETS: Array<{ minutesBefore: number; label: string; short: string }> = [
  { minutesBefore: 0, label: 'At event time', short: 'At time' },
  { minutesBefore: 5, label: '5 minutes before', short: '5m before' },
  { minutesBefore: 10, label: '10 minutes before', short: '10m before' },
  { minutesBefore: 15, label: '15 minutes before', short: '15m before' },
  { minutesBefore: 30, label: '30 minutes before', short: '30m before' },
  { minutesBefore: 60, label: '1 hour before', short: '1h before' },
  { minutesBefore: 120, label: '2 hours before', short: '2h before' },
  { minutesBefore: 1440, label: '1 day before', short: '1d before' },
  { minutesBefore: 2880, label: '2 days before', short: '2d before' },
  { minutesBefore: 10080, label: '1 week before', short: '1w before' },
]

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: true,
  sound: true,
  vibrate: true,
  requireInteraction: true,
  defaultReminders: [0, 15],
}

export const PUSH_WORKER_URL = (import.meta.env.VITE_PUSH_WORKER_URL as string | undefined)?.replace(/\/+$/, '') || ''
export const VAPID_PUBLIC_KEY = (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() || ''

export const isPushWorkerConfigured = Boolean(PUSH_WORKER_URL && VAPID_PUBLIC_KEY)

export function formatReminderLabel(minutesBefore: number): string {
  const m = Math.max(0, Math.round(minutesBefore))
  if (m === 0) return 'At event time'
  const preset = REMINDER_PRESETS.find((p) => p.minutesBefore === m)
  if (preset) return preset.label
  if (m % 10080 === 0) {
    const w = m / 10080
    return `${w} ${w === 1 ? 'week' : 'weeks'} before`
  }
  if (m % 1440 === 0) {
    const d = m / 1440
    return `${d} ${d === 1 ? 'day' : 'days'} before`
  }
  if (m % 60 === 0) {
    const h = m / 60
    return `${h} ${h === 1 ? 'hour' : 'hours'} before`
  }
  return `${m} ${m === 1 ? 'min' : 'mins'} before`
}

export function formatReminderShort(minutesBefore: number): string {
  const m = Math.max(0, Math.round(minutesBefore))
  if (m === 0) return 'At time'
  if (m % 10080 === 0) return `${m / 10080}w`
  if (m % 1440 === 0) return `${m / 1440}d`
  if (m % 60 === 0) return `${m / 60}h`
  return `${m}m`
}

export function sanitizeReminders(reminders?: ReminderOffset[] | null): ReminderOffset[] {
  if (!Array.isArray(reminders)) return []
  const seen = new Set<number>()
  const out: ReminderOffset[] = []
  for (const r of reminders) {
    if (!r || typeof r !== 'object') continue
    const mins = Math.max(0, Math.min(43200, Math.round(Number(r.minutesBefore))))
    if (!Number.isFinite(mins) || seen.has(mins)) continue
    seen.add(mins)
    out.push({
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim().slice(0, 64) : `rem_${mins}`,
      minutesBefore: mins,
    })
    if (out.length >= 20) break
  }
  return out.sort((a, b) => a.minutesBefore - b.minutesBefore)
}

export interface ScheduledReminderJob {
  /** Unique key per moment + occurrence + offset (used for dedupe on client & push worker) */
  jobId: string
  momentId: string
  title: string
  body: string
  triggerAt: number
  minutesBefore: number
  targetDate: string
  url: string
}

/**
 * Compute upcoming reminder jobs for all moments (supports both one-time and repeating moments).
 * Returns jobs falling within [nowMs - 10min, nowMs + horizonMs] sorted soonest first.
 */
export function computeUpcomingReminderJobs(
  moments: MomentItem[],
  nowMs: number,
  horizonMs = 31 * 86_400_000,
): ScheduledReminderJob[] {
  const jobs: ScheduledReminderJob[] = []
  const gracePastMs = 10 * 60_000

  for (const m of moments) {
    const reminders = sanitizeReminders(m.reminders)
    if (reminders.length === 0) continue

    const effIso = getEffectiveTargetDate(m.targetDate, nowMs, m.repeat)
    const effMs = new Date(effIso).getTime()
    if (!Number.isFinite(effMs)) continue

    // Also include the immediately preceding anchor time if it just passed within grace window
    const candidates = [effIso]
    if (m.repeat && m.repeat.frequency !== 'none') {
      const nextAfter = getEffectiveTargetDate(m.targetDate, effMs + 2000, m.repeat)
      if (nextAfter !== effIso) candidates.push(nextAfter)
    }

    for (const occIso of candidates) {
      const occMs = new Date(occIso).getTime()
      if (!Number.isFinite(occMs)) continue
      const readableWhen = formatReadableDate(occIso, m.includeTime)

      for (const rem of reminders) {
        const triggerAt = occMs - rem.minutesBefore * 60_000
        if (triggerAt < nowMs - gracePastMs || triggerAt > nowMs + horizonMs) continue

        const body =
          rem.minutesBefore === 0
            ? `Happening now • ${readableWhen}`
            : `${formatReminderLabel(rem.minutesBefore)} • ${readableWhen}`

        jobs.push({
          jobId: `${m.id}__${Math.floor(occMs / 60_000)}__${rem.minutesBefore}`,
          momentId: m.id,
          title: m.title,
          body,
          triggerAt,
          minutesBefore: rem.minutesBefore,
          targetDate: occIso,
          url: `/?moment=${encodeURIComponent(m.id)}`,
        })
      }
    }
  }

  // Dedupe & sort soonest first
  const byId = new Map<string, ScheduledReminderJob>()
  for (const j of jobs) byId.set(j.jobId, j)
  return Array.from(byId.values())
    .sort((a, b) => a.triggerAt - b.triggerAt)
    .slice(0, 200)
}

export function getNotificationPermission(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported'
  return Notification.permission
}

/** Play a soft, pleasant chime using Web Audio API (no audio file download needed) */
export function playReminderChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return
    const ctx = new AudioCtx()
    const now = ctx.currentTime
    const notes = [587.33, 880] // D5 -> A5 gentle chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.14)
      gain.gain.setValueAtTime(0.0001, now + idx * 0.14)
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.14 + 0.03)
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.14 + 0.42)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now + idx * 0.14)
      osc.stop(now + idx * 0.14 + 0.46)
    })
  } catch {
    // ignore autoplay blocks
  }
}

export interface NativeNotifyPayload {
  title: string
  body: string
  tag: string
  url?: string
  momentId?: string
  vibrate?: boolean
  requireInteraction?: boolean
  sound?: boolean
}

/** Display a notification through the Service Worker (shows on OS & lock screen) */
export async function showNativeNotification(payload: NativeNotifyPayload): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false
  if (Notification.permission !== 'granted') return false

  if (payload.sound !== false) playReminderChime()

  const options: NotificationOptions & {
    vibrate?: number[]
    renotify?: boolean
    actions?: Array<{ action: string; title: string }>
    data?: Record<string, unknown>
  } = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload.tag,
    renotify: true,
    requireInteraction: payload.requireInteraction !== false,
    silent: payload.sound === false,
    ...(payload.vibrate !== false ? { vibrate: [220, 100, 220, 100, 300] } : {}),
    actions: [
      { action: 'open', title: 'Open Day' },
      { action: 'snooze', title: 'Snooze 10m' },
    ],
    data: {
      url: payload.url || '/',
      momentId: payload.momentId || null,
      title: payload.title,
      body: payload.body,
    },
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.ready
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(payload.title, options)
        return true
      }
    }
  } catch {
    // fallback below
  }

  try {
    new Notification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      tag: payload.tag,
      requireInteraction: payload.requireInteraction !== false,
    })
    return true
  } catch {
    return false
  }
}

/** Convert base64url VAPID public key into Uint8Array for PushManager.subscribe */
function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const buffer = new ArrayBuffer(rawData.length)
  const outputArray = new Uint8Array(buffer)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export async function ensureWebPushSubscription(): Promise<PushSubscription | null> {
  if (!isPushWorkerConfigured) return null
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null
  if (Notification.permission !== 'granted') return null

  const reg = await navigator.serviceWorker.ready
  const existing = await reg.pushManager.getSubscription()
  if (existing) return existing

  return reg.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
  })
}

export async function syncPushRemindersWithWorker(
  idToken: string,
  subscription: PushSubscription,
  jobs: ScheduledReminderJob[],
  prefs: NotificationPrefs,
): Promise<boolean> {
  if (!isPushWorkerConfigured) return false
  try {
    const res = await fetch(`${PUSH_WORKER_URL}/sync`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        subscription: subscription.toJSON(),
        jobs,
        prefs: {
          vibrate: prefs.vibrate,
          sound: prefs.sound,
          requireInteraction: prefs.requireInteraction,
        },
      }),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function sendRemoteTestPush(idToken: string, subscription: PushSubscription): Promise<boolean> {
  if (!isPushWorkerConfigured) return false
  try {
    const res = await fetch(`${PUSH_WORKER_URL}/test`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ subscription: subscription.toJSON() }),
    })
    return res.ok
  } catch {
    return false
  }
}

export async function unsubscribeWebPush(idToken?: string): Promise<void> {
  try {
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    if (!sub) return
    if (isPushWorkerConfigured && idToken) {
      await fetch(`${PUSH_WORKER_URL}/unsubscribe`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      }).catch(() => undefined)
    }
    await sub.unsubscribe().catch(() => undefined)
  } catch {
    // ignore cleanup failures
  }
}
