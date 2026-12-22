import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { doc, onSnapshot, setDoc } from 'firebase/firestore'
import { auth, db } from '../lib/firebase'
import {
  computeUpcomingReminderJobs,
  DEFAULT_NOTIFICATION_PREFS,
  ensureWebPushSubscription,
  getNotificationPermission,
  isPushWorkerConfigured,
  sendRemoteTestPush,
  showNativeNotification,
  syncPushRemindersWithWorker,
  unsubscribeWebPush,
  type ScheduledReminderJob,
} from '../lib/notifications'
import type { MomentItem, NotificationPrefs, UserProfile } from '../types'

const PREFS_KEY = 'day_notification_prefs_v1'
const FIRED_KEY = 'day_fired_reminders_v1'
const SNOOZE_KEY = 'day_snoozed_reminders_v1'

interface SnoozedItem {
  id: string
  momentId: string | null
  title: string
  body: string
  triggerAt: number
}

export interface ActiveReminderToast {
  id: string
  momentId: string | null
  title: string
  body: string
}

function readPrefs(): NotificationPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (!raw) return DEFAULT_NOTIFICATION_PREFS
    const p = JSON.parse(raw) as Partial<NotificationPrefs>
    return {
      enabled: typeof p.enabled === 'boolean' ? p.enabled : DEFAULT_NOTIFICATION_PREFS.enabled,
      sound: typeof p.sound === 'boolean' ? p.sound : DEFAULT_NOTIFICATION_PREFS.sound,
      vibrate: typeof p.vibrate === 'boolean' ? p.vibrate : DEFAULT_NOTIFICATION_PREFS.vibrate,
      requireInteraction:
        typeof p.requireInteraction === 'boolean'
          ? p.requireInteraction
          : DEFAULT_NOTIFICATION_PREFS.requireInteraction,
      defaultReminders: Array.isArray(p.defaultReminders)
        ? p.defaultReminders.filter((x) => Number.isFinite(Number(x))).map((x) => Math.max(0, Math.round(Number(x))))
        : DEFAULT_NOTIFICATION_PREFS.defaultReminders,
    }
  } catch {
    return DEFAULT_NOTIFICATION_PREFS
  }
}

function readFired(): Record<string, number> {
  try {
    const raw = localStorage.getItem(FIRED_KEY)
    const parsed = raw ? (JSON.parse(raw) as Record<string, number>) : {}
    // Prune entries older than 7 days
    const cutoff = Date.now() - 7 * 86_400_000
    const next: Record<string, number> = {}
    for (const [k, v] of Object.entries(parsed)) {
      if (v > cutoff) next[k] = v
    }
    return next
  } catch {
    return {}
  }
}

function readSnoozed(): SnoozedItem[] {
  try {
    const raw = localStorage.getItem(SNOOZE_KEY)
    return raw ? (JSON.parse(raw) as SnoozedItem[]) : []
  } catch {
    return []
  }
}

export function useNotifications(
  user: UserProfile | null,
  moments: MomentItem[],
  onOpenMoment?: (momentId: string) => void,
) {
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    getNotificationPermission(),
  )
  const [prefs, setPrefs] = useState<NotificationPrefs>(() => readPrefs())
  const [pushSubscribed, setPushSubscribed] = useState(false)
  const [toast, setToast] = useState<ActiveReminderToast | null>(null)
  const [pushSyncState, setPushSyncState] = useState<'idle' | 'synced' | 'error'>('idle')

  const cloudUid = user && !user.isLocalDemo && user.provider !== 'guest' ? user.uid : null
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const momentsRef = useRef(moments)
  momentsRef.current = moments
  const onOpenRef = useRef(onOpenMoment)
  onOpenRef.current = onOpenMoment

  const upcomingJobs = useMemo(
    () => computeUpcomingReminderJobs(moments, Date.now()),
    [moments],
  )

  // Save prefs locally & sync to Firestore when signed in
  const updatePrefs = useCallback(
    (patch: Partial<NotificationPrefs>) => {
      setPrefs((prev) => {
        const next: NotificationPrefs = { ...prev, ...patch }
        try {
          localStorage.setItem(PREFS_KEY, JSON.stringify(next))
        } catch {
          // ignore
        }
        if (cloudUid && db) {
          void setDoc(
            doc(db, 'users', cloudUid, 'meta', 'notifications'),
            { ...next, updatedAt: Date.now() },
            { merge: true },
          ).catch(() => undefined)
        }
        return next
      })
    },
    [cloudUid],
  )

  // Real-time sync of notification prefs from Firestore across devices
  useEffect(() => {
    if (!cloudUid || !db) return
    return onSnapshot(
      doc(db, 'users', cloudUid, 'meta', 'notifications'),
      (snap) => {
        if (!snap.exists()) return
        const p = snap.data() as Partial<NotificationPrefs>
        setPrefs((prev) => {
          const next: NotificationPrefs = {
            enabled: typeof p.enabled === 'boolean' ? p.enabled : prev.enabled,
            sound: typeof p.sound === 'boolean' ? p.sound : prev.sound,
            vibrate: typeof p.vibrate === 'boolean' ? p.vibrate : prev.vibrate,
            requireInteraction:
              typeof p.requireInteraction === 'boolean'
                ? p.requireInteraction
                : prev.requireInteraction,
            defaultReminders: Array.isArray(p.defaultReminders)
              ? p.defaultReminders
                  .filter((x) => Number.isFinite(Number(x)))
                  .map((x) => Math.max(0, Math.round(Number(x))))
                  .slice(0, 20)
              : prev.defaultReminders,
          }
          try {
            localStorage.setItem(PREFS_KEY, JSON.stringify(next))
          } catch {
            // ignore
          }
          return next
        })
      },
      () => undefined,
    )
  }, [cloudUid])

  // Check existing Web Push subscription status
  useEffect(() => {
    let active = true
    if (!('serviceWorker' in navigator) || !('PushManager' in window)) return
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then((sub) => {
        if (active) setPushSubscribed(Boolean(sub))
      })
      .catch(() => undefined)
    return () => {
      active = false
    }
  }, [permission])

  // Listen to messages from Service Worker (Open moment / Snooze 10m)
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    const onMessage = (e: MessageEvent) => {
      const msg = e.data
      if (!msg || typeof msg !== 'object') return
      if (msg.type === 'OPEN_MOMENT' && typeof msg.momentId === 'string') {
        onOpenRef.current?.(msg.momentId)
      }
      if (msg.type === 'SNOOZE_REMINDER') {
        const list = readSnoozed()
        list.push({
          id: `snooze_${Date.now()}`,
          momentId: msg.momentId || null,
          title: msg.title || 'Day Reminder',
          body: `Snoozed • ${msg.body || 'Time to check your moment'}`,
          triggerAt: Date.now() + (Number(msg.delayMs) || 10 * 60_000),
        })
        localStorage.setItem(SNOOZE_KEY, JSON.stringify(list))
      }
    }
    navigator.serviceWorker.addEventListener('message', onMessage)
    return () => navigator.serviceWorker.removeEventListener('message', onMessage)
  }, [])

  // Auto-sync Web Push subscription + upcoming reminder schedule to Push Worker whenever moments change
  useEffect(() => {
    if (!isPushWorkerConfigured || !cloudUid || !auth?.currentUser) return
    if (permission !== 'granted' || !prefs.enabled) return

    let cancelled = false
    const timer = window.setTimeout(async () => {
      try {
        const sub = await ensureWebPushSubscription()
        if (!sub || cancelled) return
        setPushSubscribed(true)
        const token = await auth!.currentUser!.getIdToken()
        const jobs = computeUpcomingReminderJobs(momentsRef.current, Date.now())
        const ok = await syncPushRemindersWithWorker(token, sub, jobs, prefsRef.current)
        if (!cancelled) setPushSyncState(ok ? 'synced' : 'error')
      } catch {
        if (!cancelled) setPushSyncState('error')
      }
    }, 1200)

    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [cloudUid, permission, prefs.enabled, prefs.sound, prefs.vibrate, prefs.requireInteraction, moments])

  const snoozeToast = useCallback((item: ActiveReminderToast, minutes = 10) => {
    const list = readSnoozed()
    list.push({
      id: `snooze_${Date.now()}`,
      momentId: item.momentId,
      title: item.title,
      body: `Snoozed • ${item.body}`,
      triggerAt: Date.now() + minutes * 60_000,
    })
    localStorage.setItem(SNOOZE_KEY, JSON.stringify(list))
    setToast(null)
  }, [])

  // Live local reminder scheduler (fires exact notifications while app/browser is alive or waking from background)
  useEffect(() => {
    const fireJob = (job: Pick<ScheduledReminderJob, 'jobId' | 'momentId' | 'title' | 'body' | 'url'>) => {
      const p = prefsRef.current
      if (!p.enabled) return
      setToast({
        id: job.jobId,
        momentId: job.momentId,
        title: job.title,
        body: job.body,
      })
      if (getNotificationPermission() === 'granted') {
        void showNativeNotification({
          title: job.title,
          body: job.body,
          tag: job.jobId,
          url: job.url,
          momentId: job.momentId,
          vibrate: p.vibrate,
          sound: p.sound,
          requireInteraction: p.requireInteraction,
        })
      }
    }

    const tick = () => {
      if (!prefsRef.current.enabled) return
      const nowMs = Date.now()
      const fired = readFired()
      let changed = false

      // 1. Check due reminders for all moments (including repeating moments)
      const jobs = computeUpcomingReminderJobs(momentsRef.current, nowMs, 24 * 60 * 60_000)
      for (const job of jobs) {
        if (job.triggerAt <= nowMs && nowMs - job.triggerAt <= 10 * 60_000) {
          if (!fired[job.jobId]) {
            fired[job.jobId] = nowMs
            changed = true
            fireJob(job)
          }
        }
      }

      if (changed) {
        try {
          localStorage.setItem(FIRED_KEY, JSON.stringify(fired))
        } catch {
          // ignore
        }
      }

      // 2. Check snoozed reminders
      const snoozed = readSnoozed()
      if (snoozed.length > 0) {
        const remaining: SnoozedItem[] = []
        for (const s of snoozed) {
          if (s.triggerAt <= nowMs) {
            fireJob({
              jobId: s.id,
              momentId: s.momentId || '',
              title: s.title,
              body: s.body,
              url: s.momentId ? `/?moment=${encodeURIComponent(s.momentId)}` : '/',
            })
          } else {
            remaining.push(s)
          }
        }
        if (remaining.length !== snoozed.length) {
          localStorage.setItem(SNOOZE_KEY, JSON.stringify(remaining))
        }
      }
    }

    tick()
    const id = window.setInterval(tick, 15_000)
    const onVis = () => {
      setPermission(getNotificationPermission())
      if (document.visibilityState === 'visible') tick()
    }
    document.addEventListener('visibilitychange', onVis)
    return () => {
      window.clearInterval(id)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [])

  const enableNotifications = useCallback(async (): Promise<{
    ok: boolean
    message: string
  }> => {
    if (!('Notification' in window)) {
      setPermission('unsupported')
      return {
        ok: false,
        message:
          'Notifications are not supported in this browser. On iPhone/iPad, install Day to Home Screen first (Safari 16.4+).',
      }
    }

    const result = await Notification.requestPermission()
    setPermission(result)
    if (result !== 'granted') {
      return {
        ok: false,
        message:
          result === 'denied'
            ? 'Notifications are blocked in your browser/phone settings. Allow notifications for days.sni.org.in and try again.'
            : 'Notification permission was dismissed.',
      }
    }

    updatePrefs({ enabled: true })

    // Try registering real Web Push subscription if Worker is configured
    if (isPushWorkerConfigured && cloudUid && auth?.currentUser) {
      try {
        const sub = await ensureWebPushSubscription()
        if (sub) {
          setPushSubscribed(true)
          const token = await auth.currentUser.getIdToken()
          const jobs = computeUpcomingReminderJobs(momentsRef.current, Date.now())
          const ok = await syncPushRemindersWithWorker(token, sub, jobs, prefsRef.current)
          setPushSyncState(ok ? 'synced' : 'error')
        }
      } catch {
        setPushSyncState('error')
      }
    }

    await showNativeNotification({
      title: 'Day Notifications Active',
      body: 'Reminders will alert you right here & on your lock screen.',
      tag: 'day-enabled-welcome',
      vibrate: prefsRef.current.vibrate,
      sound: prefsRef.current.sound,
      requireInteraction: false,
    })

    return {
      ok: true,
      message: isPushWorkerConfigured
        ? 'Lock-screen push notifications enabled & synced!'
        : 'Notifications enabled! Use Send Test Notification to check your lock screen.',
    }
  }, [cloudUid, updatePrefs])

  const disableNotifications = useCallback(async () => {
    updatePrefs({ enabled: false })
    let token: string | undefined
    if (auth?.currentUser) {
      token = await auth.currentUser.getIdToken().catch(() => undefined)
    }
    await unsubscribeWebPush(token)
    setPushSubscribed(false)
    setPushSyncState('idle')
  }, [updatePrefs])

  const sendTestNotification = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    if (getNotificationPermission() !== 'granted') {
      const enabled = await enableNotifications()
      if (!enabled.ok) return enabled
    }

    // Prefer remote Web Push test when Worker is connected (proves real locked-phone delivery!)
    if (isPushWorkerConfigured && cloudUid && auth?.currentUser) {
      try {
        const sub = await ensureWebPushSubscription()
        if (sub) {
          const token = await auth.currentUser.getIdToken()
          const remoteOk = await sendRemoteTestPush(token, sub)
          if (remoteOk) {
            return {
              ok: true,
              message: 'Push sent via server! Lock your phone to check it on the lock screen.',
            }
          }
        }
      } catch {
        // fall through to local SW notification
      }
    }

    const ok = await showNativeNotification({
      title: 'Day Test Reminder',
      body: 'Your notifications, sound & lock-screen alerts are working!',
      tag: `day-test-${Date.now()}`,
      url: '/',
      vibrate: prefsRef.current.vibrate,
      sound: prefsRef.current.sound,
      requireInteraction: prefsRef.current.requireInteraction,
    })

    return ok
      ? { ok: true, message: 'Test notification sent!' }
      : { ok: false, message: 'Could not display notification. Check browser notification settings.' }
  }, [cloudUid, enableNotifications])

  return {
    permission,
    prefs,
    pushSubscribed,
    pushWorkerConfigured: isPushWorkerConfigured,
    pushSyncState,
    upcomingJobs,
    toast,
    dismissToast: () => setToast(null),
    snoozeToast,
    updatePrefs,
    enableNotifications,
    disableNotifications,
    sendTestNotification,
  }
}
