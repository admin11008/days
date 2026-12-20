import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Check,
  Download,
  RefreshCw,
  RotateCcw,
  Settings,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import type { SyncStatus } from '../hooks/useMoments'

interface SettingsModalProps {
  syncStatus: SyncStatus
  syncError: string | null
  lastSyncedAt: number | null
  onForceSync: () => Promise<string>
  onExportJson: () => string
  onImportJson: (raw: string) => void
  onResetSamples: () => void
  onClose: () => void
}

export function SettingsModal({
  syncStatus,
  syncError,
  lastSyncedAt,
  onForceSync,
  onExportJson,
  onImportJson,
  onResetSamples,
  onClose,
}: SettingsModalProps) {
  const { user } = useAuth()
  const [syncing, setSyncing] = useState(false)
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
                Cloud sync &amp; data backup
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

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-6">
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

          {/* Backup & Restore */}
          <div className="space-y-3 rounded-2xl border border-slate-200/70 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
            <p className="text-xs font-extrabold text-slate-900 dark:text-white">
              Data Backup &amp; Workspace
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Export your moments &amp; folders metadata as JSON (uploaded video/photo files remain in this browser&apos;s IndexedDB).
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
