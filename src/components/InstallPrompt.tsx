import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  BellRing,
  Download,
  MoreVertical,
  PlusSquare,
  RefreshCw,
  Share,
  Smartphone,
  WifiOff,
  X,
  Zap,
} from 'lucide-react'
import {
  applyAppUpdate,
  closeInstallPopup,
  dismissAppUpdate,
  isMobileOrTablet,
  openInstallPopup,
  promptInstall,
  usePWAInstall,
} from '../hooks/usePWAInstall'

const DISMISS_KEY = 'day_install_dismissed_at'
const DISMISS_DAYS = 3

/** Install button with icon (used in top bar, login screen, etc.) */
export function InstallButton({
  variant = 'toolbar',
}: {
  variant?: 'toolbar' | 'pill'
}) {
  const { installed } = usePWAInstall()
  if (installed) return null

  if (variant === 'pill') {
    return (
      <button
        type="button"
        onClick={openInstallPopup}
        className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-500/30 transition hover:brightness-110"
      >
        <Download className="h-4 w-4" />
        Install Day App
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={openInstallPopup}
      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-500/15 px-2.5 py-2 text-xs font-bold text-emerald-700 ring-1 ring-emerald-500/30 transition hover:bg-emerald-500 hover:text-white dark:text-emerald-300"
      title="Install Day app"
      aria-label="Install Day app"
    >
      <Download className="h-4 w-4" />
      <span className="hidden sm:inline">Install</span>
    </button>
  )
}

/** Floating live-update banner whenever a new version of Day is deployed */
export function AppUpdateBanner() {
  const { updateReady } = usePWAInstall()

  return (
    <AnimatePresence>
      {updateReady && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          className="fixed right-3 bottom-24 left-3 z-[85] mx-auto flex max-w-md items-center justify-between gap-3 rounded-2xl border border-emerald-400/40 bg-slate-950/92 px-4 py-3 text-white shadow-2xl backdrop-blur-xl lg:right-5 lg:bottom-5 lg:left-auto"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-500/20 text-emerald-300">
              <RefreshCw className="h-4 w-4" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold">New update live</p>
              <p className="truncate text-[11px] text-slate-300">
                Refresh to get the latest version of Day.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={applyAppUpdate}
              className="cursor-pointer rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-emerald-400"
            >
              Update
            </button>
            <button
              type="button"
              onClick={dismissAppUpdate}
              className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
              aria-label="Dismiss update"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Popup / bottom sheet that invites the user to install the app */
export function InstallPopup() {
  const { installed, canPrompt, popupOpen, ios } = usePWAInstall()

  // Auto-open once on phones & tablets (respecting recent dismissals)
  useEffect(() => {
    if (installed) return
    const last = Number(localStorage.getItem(DISMISS_KEY) || 0)
    if (last && Date.now() - last < DISMISS_DAYS * 86400000) return
    const timer = window.setTimeout(() => {
      if (isMobileOrTablet() || canPrompt) openInstallPopup()
    }, 3500)
    return () => window.clearTimeout(timer)
  }, [installed, canPrompt])

  const dismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
    closeInstallPopup()
  }

  const handleInstall = async () => {
    const result = await promptInstall()
    if (result === 'dismissed') dismiss()
  }

  return (
    <AnimatePresence>
      {popupOpen && !installed && (
        <div
          className="fixed inset-0 z-[90] flex items-end justify-center bg-black/55 backdrop-blur-sm sm:items-center sm:p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) dismiss()
          }}
        >
          <motion.div
            initial={{ y: 60, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 340, damping: 30 }}
            className="glass-panel-strong safe-bottom relative w-full max-w-md rounded-t-3xl p-6 sm:rounded-3xl"
          >
            {/* Grab handle (mobile) */}
            <div className="mx-auto mb-4 h-1.5 w-12 rounded-full bg-slate-300/80 sm:hidden dark:bg-white/20" />

            <button
              type="button"
              onClick={dismiss}
              className="absolute top-4 right-4 cursor-pointer rounded-xl p-2 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10"
              aria-label="Close install popup"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-4">
              <img
                src="/icons/icon-192.png"
                alt="Day app icon"
                className="h-16 w-16 rounded-2xl shadow-xl shadow-indigo-500/30"
              />
              <div>
                <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Install Day</h2>
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  days.sni.org.in • Free app
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Add Day to your home screen and open it like a real app — full screen, fast, and always one tap away.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              {[
                { icon: Smartphone, label: 'Home screen icon' },
                { icon: Zap, label: 'Opens instantly' },
                { icon: WifiOff, label: 'Works offline' },
                { icon: BellRing, label: 'Full screen app' },
              ].map((f) => (
                <div
                  key={f.label}
                  className="flex items-center gap-2 rounded-xl bg-slate-900/5 px-3 py-2 text-xs font-semibold text-slate-700 dark:bg-white/6 dark:text-slate-200"
                >
                  <f.icon className="h-4 w-4 shrink-0 text-indigo-500" />
                  {f.label}
                </div>
              ))}
            </div>

            {canPrompt ? (
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={dismiss}
                  className="flex-1 cursor-pointer rounded-xl border border-slate-300/80 px-4 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
                >
                  Not now
                </button>
                <button
                  type="button"
                  onClick={() => void handleInstall()}
                  className="flex flex-[1.4] cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-600 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-indigo-500/30 transition hover:brightness-110"
                >
                  <Download className="h-4 w-4" />
                  Install App
                </button>
              </div>
            ) : (
              <div className="mt-5 space-y-3">
                <div className="rounded-2xl border border-indigo-500/25 bg-indigo-500/8 p-4">
                  <p className="mb-2.5 text-xs font-bold tracking-wider text-indigo-600 uppercase dark:text-indigo-300">
                    {ios ? 'On iPhone / iPad (Safari)' : 'How to install'}
                  </p>
                  {ios ? (
                    <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                      <li className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">1</span>
                        Tap the <Share className="mx-0.5 inline h-4 w-4 text-sky-500" /> <b>Share</b> button
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">2</span>
                        Choose <PlusSquare className="mx-0.5 inline h-4 w-4 text-sky-500" /> <b>Add to Home Screen</b>
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">3</span>
                        Tap <b>Add</b> — Day appears on your home screen!
                      </li>
                    </ol>
                  ) : (
                    <ol className="space-y-2 text-sm text-slate-700 dark:text-slate-200">
                      <li className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">1</span>
                        Open the browser menu <MoreVertical className="mx-0.5 inline h-4 w-4 text-sky-500" />
                      </li>
                      <li className="flex items-center gap-2">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-600 text-[11px] font-bold text-white">2</span>
                        Tap <b>Install app</b> or <b>Add to Home screen</b>
                      </li>
                    </ol>
                  )}
                </div>
                <button
                  type="button"
                  onClick={dismiss}
                  className="w-full cursor-pointer rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white dark:bg-white dark:text-slate-900"
                >
                  Got it
                </button>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
