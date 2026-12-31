import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Bell,
  BellOff,
  Check,
  Download,
  RefreshCw,
  RotateCcw,
  Send,
  Settings,
  Smartphone,
  Upload,
  Volume2,
  X,
  AlertCircle,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import type { SyncStatus } from '../hooks/useMoments'
import type { NotificationPrefs } from '../types'
import { REMINDER_PRESETS } from '../lib/notifications'
import { MAX_JSON_IMPORT_BYTES } from '../lib/security'

interface SettingsModalProps {
  syncStatus: SyncStatus
  syncError: string | null
  lastSyncedAt: number | null
  notificationPermission: NotificationPermission | 'unsupported'
  notificationPrefs: NotificationPrefs
  pushSubscribed: boolean
  pushWorkerConfigured: boolean
  pushSyncState: 'idle' | 'synced' | 'error'
  upcomingReminderCount: number
  onUpdateNotificationPrefs: (patch: Partial<NotificationPrefs>) => void
  onEnableNotifications: () => Promise<{ ok: boolean; message: string }>
  onDisableNotifications: () => Promise<void>
  onSendTestNotification: () => Promise<{ ok: boolean; message: string }>
  onForceSync: () => Promise<string>
  onExportJson: () => string
  onImportJson: (raw: string) => void
  onResetSamples: () => void
  watermarkEnabled: boolean
  onToggleWatermark: (enabled: boolean) => void
  onClose: () => void
}

export function SettingsModal({
  syncStatus,
  syncError,
  lastSyncedAt,
  notificationPermission,
  notificationPrefs,
  pushSubscribed,
  pushWorkerConfigured,
  pushSyncState,
  upcomingReminderCount,
  onUpdateNotificationPrefs,
  onEnableNotifications,
  onDisableNotifications,
  onSendTestNotification,
  onForceSync,
  onExportJson,
  onImportJson,
  onResetSamples,
  watermarkEnabled,
  onToggleWatermark,
  onClose,
}: SettingsModalProps) {
  const { user } = useAuth()
  const [syncing, setSyncing] = useState(false)
  const [notifBusy, setNotifBusy] = useState(false)
  const [notifMsg, setNotifMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const handleSyncNow = async () => {
    setSyncing(true)
    setMsg(null)
    try {
      const result = await onForceSync()
      setMsg({ type: 'ok', text: result })
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Sync failed.' })
    } finally {
      setSyncing(false)
    }
  }

  const handleEnableNotif = async () => {
    setNotifBusy(true)
    setNotifMsg(null)
    try {
      const res = await onEnableNotifications()
      setNotifMsg({ type: res.ok ? 'ok' : 'err', text: res.message })
    } finally {
      setNotifBusy(false)
    }
  }

  const handleDisableNotif = async () => {
    setNotifBusy(true)
    setNotifMsg(null)
    try {
      await onDisableNotifications()
      setNotifMsg({ type: 'ok', text: 'Notifications turned off on this device.' })
    } finally {
      setNotifBusy(false)
    }
  }

  const handleTestNotif = async () => {
    setNotifBusy(true)
    setNotifMsg(null)
    try {
      const res = await onSendTestNotification()
      setNotifMsg({ type: res.ok ? 'ok' : 'err', text: res.message })
    } finally {
      setNotifBusy(false)
    }
  }

  const toggleDefaultReminder = (mins: number) => {
    const exists = notificationPrefs.defaultReminders.includes(mins)
    const next = exists
      ? notificationPrefs.defaultReminders.filter((m) => m !== mins)
      : [...notificationPrefs.defaultReminders, mins].sort((a, b) => a - b)
    onUpdateNotificationPrefs({ defaultReminders: next })
  }

  const handleExport = () => {
    const json = onExportJson()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `day-backup-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
    setMsg({ type: 'ok', text: 'Backup exported as JSON.' })
  }

  const handleImport = async (file?: File) => {
    if (!file) return
    if (file.size > MAX_JSON_IMPORT_BYTES) {
      setMsg({ type: 'err', text: 'Backup file exceeds 5 MB limit.' })
      return
    }
    try {
      const text = await file.text()
      onImportJson(text)
      setMsg({ type: 'ok', text: 'Backup imported successfully!' })
    } catch (err) {
      setMsg({ type: 'err', text: err instanceof Error ? err.message : 'Invalid backup file.' })
    }
  }

  const statusMeta: Record<SyncStatus, { label: string; dot: string }> = {
    live: { label: 'Live Sync Active', dot: 'bg-emerald-400' },
    syncing: { label: 'Syncing...', dot: 'bg-sky-400 animate-pulse' },
    offline: { label: 'Offline (will sync automatically)', dot: 'bg-amber-400' },
    error: { label: 'Sync Error', dot: 'bg-rose-500' },
    local: { label: 'Local Mode (Guest)', dot: 'bg-slate-400' },
  }

  const st = statusMeta[syncStatus]
  const notifActive = notificationPermission === 'granted' && notificationPrefs.enabled

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-panel-strong flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200/70 px-6 py-4 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-700 to-indigo-600 text-white shadow">
              <Settings className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Settings
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Notifications, reminders, cloud sync &amp; backup
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl p-2 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5 sm:p-6">
          {/* Notifications & Lock-Screen Reminders */}
          <div className="space-y-3.5 rounded-2xl border border-violet-500/25 bg-violet-500/8 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                    notifActive
                      ? 'bg-emerald-500/20 text-emerald-500'
                      : notificationPermission === 'denied'
                        ? 'bg-rose-500/20 text-rose-500'
                        : 'bg-violet-500/20 text-violet-500'
                  }`}
                >
                  {notifActive ? <Bell className="h-4.5 w-4.5" /> : <BellOff className="h-4.5 w-4.5" />}
                </div>
                <div>
                  <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Notifications &amp; Reminders
                  </p>
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {notifActive
                      ? pushWorkerConfigured && pushSubscribed
                        ? `Lock-screen push active (${pushSyncState === 'synced' ? 'synced' : 'syncing'}) • ${upcomingReminderCount} queued`
                        : `Active on this device • ${upcomingReminderCount} upcoming`
                      : notificationPermission === 'denied'
                        ? 'Blocked in browser settings — allow notifications for days.sni.org.in'
                        : notificationPermission === 'unsupported'
                          ? 'Install Day to Home Screen on iPhone/iPad (Safari 16.4+) for alerts'
                          : 'Enable alerts for upcoming moments & reminders'}
                  </p>
                </div>
              </div>

              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                  notifActive
                    ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300'
                    : notificationPermission === 'denied'
                      ? 'bg-rose-500/20 text-rose-700 dark:text-rose-300'
                      : 'bg-slate-900/10 text-slate-600 dark:bg-white/10 dark:text-slate-300'
                }`}
              >
                {notifActive ? 'ON' : notificationPermission === 'denied' ? 'Blocked' : 'OFF'}
              </span>
            </div>

            <div className="flex flex-wrap gap-2">
              {!notifActive ? (
                <button
                  type="button"
                  onClick={() => void handleEnableNotif()}
                  disabled={notifBusy || notificationPermission === 'unsupported'}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-violet-500 to-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow transition hover:brightness-110 disabled:opacity-50"
                >
                  <Bell className="h-3.5 w-3.5" />
                  Enable Notifications
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDisableNotif()}
                  disabled={notifBusy}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300/80 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 disabled:opacity-50 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  <BellOff className="h-3.5 w-3.5" />
                  Turn Off
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleTestNotif()}
                disabled={notifBusy || notificationPermission === 'unsupported'}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-emerald-600 disabled:opacity-50 dark:bg-white dark:text-slate-900 dark:hover:bg-emerald-400"
              >
                <Send className="h-3.5 w-3.5" />
                Send Test Notification
              </button>
            </div>

            {/* Toggles */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white/65 px-3 py-2 text-xs font-semibold text-slate-800 dark:bg-white/6 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <Volume2 className="h-3.5 w-3.5 text-violet-500" />
                  Sound
                </span>
                <input
                  type="checkbox"
                  checked={notificationPrefs.sound}
                  onChange={(e) => onUpdateNotificationPrefs({ sound: e.target.checked })}
                  className="h-4 w-4 accent-violet-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white/65 px-3 py-2 text-xs font-semibold text-slate-800 dark:bg-white/6 dark:text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <Smartphone className="h-3.5 w-3.5 text-sky-500" />
                  Vibrate
                </span>
                <input
                  type="checkbox"
                  checked={notificationPrefs.vibrate}
                  onChange={(e) => onUpdateNotificationPrefs({ vibrate: e.target.checked })}
                  className="h-4 w-4 accent-violet-600"
                />
              </label>

              <label className="flex cursor-pointer items-center justify-between gap-2 rounded-xl bg-white/65 px-3 py-2 text-xs font-semibold text-slate-800 dark:bg-white/6 dark:text-slate-200">
                <span>Stay on Screen</span>
                <input
                  type="checkbox"
                  checked={notificationPrefs.requireInteraction}
                  onChange={(e) =>
                    onUpdateNotificationPrefs({ requireInteraction: e.target.checked })
                  }
                  className="h-4 w-4 accent-violet-600"
                />
              </label>
            </div>

            {/* Default reminder presets for new moments */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                Default reminders for new moments:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {REMINDER_PRESETS.filter((p) => [0, 5, 15, 30, 60, 1440].includes(p.minutesBefore)).map(
                  (opt) => {
                    const selected = notificationPrefs.defaultReminders.includes(opt.minutesBefore)
                    return (
                      <button
                        key={opt.minutesBefore}
                        type="button"
                        onClick={() => toggleDefaultReminder(opt.minutesBefore)}
                        className={`cursor-pointer rounded-full px-2.5 py-1 text-[11px] font-semibold transition ${
                          selected
                            ? 'bg-violet-600 text-white shadow-sm'
                            : 'bg-white/75 text-slate-600 ring-1 ring-slate-300/70 dark:bg-white/8 dark:text-slate-300 dark:ring-white/15'
                        }`}
                      >
                        {opt.short}
                      </button>
                    )
                  },
                )}
              </div>
            </div>

            {!pushWorkerConfigured && (
              <p className="rounded-xl bg-amber-500/12 px-3 py-2 text-[11px] font-medium leading-relaxed text-amber-800 dark:text-amber-200">
                For closed-app locked-phone push delivery (even after hours in sleep mode), connect the free Cloudflare Push Worker.
              </p>
            )}

            {notifMsg && (
              <div
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                  notifMsg.type === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                }`}
              >
                {notifMsg.type === 'ok' ? (
                  <Check className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                )}
                <span>{notifMsg.text}</span>
              </div>
            )}
          </div>

          {/* Cloud Sync Control */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className={`h-2.5 w-2.5 rounded-full ${st.dot}`} />
                <p className="text-sm font-bold text-slate-900 dark:text-white">{st.label}</p>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {syncError
                  ? syncError
                  : lastSyncedAt
                    ? `Last synced: ${new Date(lastSyncedAt).toLocaleTimeString()}`
                    : 'Moments & folders sync automatically across devices.'}
                {user && user.provider !== 'guest' && (
                  <span className="ml-2 font-mono opacity-70">ID: {user.uid.slice(0, 6)}</span>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleSyncNow()}
              disabled={syncing || user?.provider === 'guest'}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-bold text-white shadow transition hover:bg-indigo-500 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {syncing ? 'Syncing...' : 'Sync Now'}
            </button>
          </div>

          {/* Privacy & Anti-Leak Watermark */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-slate-200/70 bg-white/60 px-4 py-3 dark:border-white/10 dark:bg-white/5">
            <div>
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                Privacy Watermark Overlay
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Subtle background email watermark (non-blocking) for screen-sharing protection.
              </p>
            </div>
            <input
              type="checkbox"
              checked={watermarkEnabled}
              onChange={(e) => onToggleWatermark(e.target.checked)}
              className="h-4 w-4 shrink-0 accent-indigo-600"
            />
          </label>

          {/* Backup & Restore */}
          <div className="space-y-3 rounded-2xl border border-slate-200/70 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
            <p className="text-xs font-extrabold text-slate-900 dark:text-white">
              Data Backup &amp; Workspace
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Export your moments &amp; folders metadata as JSON.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-indigo-600 dark:bg-white dark:text-slate-900"
              >
                <Download className="h-3.5 w-3.5" />
                Export JSON
              </button>
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300/80 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Upload className="h-3.5 w-3.5" />
                Import JSON
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!window.confirm('Delete ALL moments and folders from this workspace? This cannot be undone.')) return
                  onResetSamples()
                  setMsg({ type: 'ok', text: 'Workspace cleared.' })
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-bold text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear All Data
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={(e) => void handleImport(e.target.files?.[0])}
              />
            </div>

            {msg && (
              <div
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold ${
                  msg.type === 'ok'
                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                    : 'bg-rose-500/12 text-rose-700 dark:text-rose-300'
                }`}
              >
                {msg.type === 'ok' ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <AlertCircle className="h-3.5 w-3.5" />
                )}
                {msg.text}
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  )
}
