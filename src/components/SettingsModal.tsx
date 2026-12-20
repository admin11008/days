import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Check,
  Cloud,
  Copy,
  Download,
  RotateCcw,
  Settings,
  Upload,
  X,
  AlertCircle,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'

interface SettingsModalProps {
  onExportJson: () => string
  onImportJson: (raw: string) => void
  onResetSamples: () => void
  onClose: () => void
}

const ENV_SNIPPET = `VITE_FIREBASE_API_KEY=your_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.appspot.com
VITE_FIREBASE_MESSAGING_SENDER_ID=1234567890
VITE_FIREBASE_APP_ID=1:1234567890:web:abcdef`

export function SettingsModal({
  onExportJson,
  onImportJson,
  onResetSamples,
  onClose,
}: SettingsModalProps) {
  const { user, isFirebaseReady } = useAuth()
  const [copied, setCopied] = useState(false)
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const handleCopyEnv = async () => {
    try {
      await navigator.clipboard.writeText(ENV_SNIPPET)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  const handleExport = () => {
    const json = onExportJson()
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `days-backup-${new Date().toISOString().slice(0, 10)}.json`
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
        className="glass-panel-strong flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-3xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200/70 px-6 py-4 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-700 to-indigo-600 text-white shadow">
              <Settings className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Account &amp; Cloud Setup
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Manage Firebase Gmail auth &amp; data backups
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl p-2 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-6">
          {/* Current Account */}
          <div className="rounded-2xl border border-slate-200/70 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
            <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
              Signed-In Profile
            </p>
            <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
              {user?.displayName}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
              <Cloud className="h-3 w-3" />
              {isFirebaseReady
                ? 'Live Firebase Auth Active'
                : 'Local-First Mode (Browser Storage + IndexedDB)'}
            </div>
          </div>

          {/* Firebase Setup Guide */}
          <div className="space-y-2.5 rounded-2xl border border-sky-500/25 bg-sky-500/8 p-4">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                {isFirebaseReady
                  ? 'Firebase Google & Email Auth Connected ✓'
                  : 'Connect Live Google (Gmail) & Email Auth via Firebase'}
              </p>
              <button
                type="button"
                onClick={handleCopyEnv}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1 text-[10px] font-bold text-white dark:bg-white dark:text-slate-900"
              >
                {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy .env'}
              </button>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              Create a free Firebase project, enable <strong>Google</strong> and{' '}
              <strong>Email/Password</strong> under Authentication → Sign-in method, and paste these keys into a <code className="font-mono">.env</code> file in your project root:
            </p>
            <pre className="overflow-x-auto rounded-xl bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
              {ENV_SNIPPET}
            </pre>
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
