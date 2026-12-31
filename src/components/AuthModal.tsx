import { useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Clock,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  Lock,
  User as UserIcon,
  Sparkles,
  ArrowRight,
  CheckCircle2,
  AlertCircle,
  X,
} from 'lucide-react'
import { useAuth } from '../contexts/AuthContext'
import { checkRateLimit } from '../lib/security'
import { InstallButton } from './InstallPrompt'

function GoogleIcon() {
  return (
    <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
      />
    </svg>
  )
}

interface AuthModalProps {
  /** If true, renders as full-screen welcome gate; otherwise closable modal */
  fullScreen?: boolean
  onClose?: () => void
}

export function AuthModal({ fullScreen = false, onClose }: AuthModalProps) {
  const {
    isFirebaseReady,
    signInWithGoogle,
    signInWithEmail,
    signUpWithEmail,
    resetPassword,
    continueAsGuest,
  } = useAuth()

  const [mode, setMode] = useState<'signin' | 'signup' | 'forgot'>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [showDemoGoogle, setShowDemoGoogle] = useState(false)
  const [demoGmail, setDemoGmail] = useState('')
  const [demoName, setDemoName] = useState('')

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    const rl = checkRateLimit(mode === 'forgot' ? 'auth_reset' : 'auth_submit', mode === 'forgot' ? 4 : 8, 60_000)
    if (!rl.allowed) {
      setError(`Too many attempts. Please wait ${rl.retryAfterSec}s before trying again.`)
      return
    }
    setBusy(true)
    try {
      if (mode === 'signin') {
        await signInWithEmail(email, password)
        onClose?.()
      } else if (mode === 'signup') {
        await signUpWithEmail(name, email, password)
        onClose?.()
      } else {
        const msg = await resetPassword(email)
        setNotice(msg)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.')
    } finally {
      setBusy(false)
    }
  }

  const handleGoogleClick = async () => {
    setError(null)
    setNotice(null)
    if (isFirebaseReady) {
      setBusy(true)
      try {
        await signInWithGoogle()
        onClose?.()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Google sign-in failed.')
      } finally {
        setBusy(false)
      }
    } else {
      setShowDemoGoogle(true)
    }
  }

  const handleDemoGoogleConfirm = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!demoGmail.trim()) {
      setError('Enter a Gmail address to sign in locally.')
      return
    }
    setBusy(true)
    try {
      await signInWithGoogle(demoGmail, demoName)
      onClose?.()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.')
    } finally {
      setBusy(false)
    }
  }

  const card = (
    <motion.div
      initial={{ opacity: 0, y: 18, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 12, scale: 0.97 }}
      transition={{ duration: 0.25 }}
      className="glass-panel-strong relative w-full max-w-md overflow-hidden rounded-3xl p-6 sm:p-8"
    >
      {!fullScreen && onClose && (
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 rounded-xl p-2 text-slate-500 transition hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-white/10 dark:hover:text-white"
          aria-label="Close sign in"
        >
          <X className="h-4 w-4" />
        </button>
      )}

      {/* Brand */}
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3 flex h-13 w-13 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-600 text-white shadow-lg shadow-indigo-500/30">
          <Clock className="h-7 w-7" />
        </div>
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Welcome to Day
        </h1>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">
          Track every future countdown &amp; past memory live — with photos, videos, YouTube embeds &amp; folders.
        </p>
        {!isFirebaseReady && (
          <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-sky-500/15 px-3 py-1 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-500/25 dark:text-sky-300">
            <Sparkles className="h-3 w-3" />
            Local-First Mode • Ready for Firebase Cloud
          </span>
        )}
      </div>

      {/* Tabs */}
      {!showDemoGoogle && mode !== 'forgot' && (
        <div className="mb-5 grid grid-cols-2 rounded-2xl bg-slate-200/65 p-1 dark:bg-white/8">
          <button
            type="button"
            onClick={() => {
              setMode('signin')
              setError(null)
              setNotice(null)
            }}
            className={`cursor-pointer rounded-xl py-2 text-sm font-semibold transition ${
              mode === 'signin'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup')
              setError(null)
              setNotice(null)
            }}
            className={`cursor-pointer rounded-xl py-2 text-sm font-semibold transition ${
              mode === 'signup'
                ? 'bg-white text-slate-900 shadow-sm dark:bg-white/15 dark:text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {showDemoGoogle ? (
          <motion.form
            key="demo-google"
            initial={{ opacity: 0, x: 10 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -10 }}
            onSubmit={handleDemoGoogleConfirm}
            className="space-y-3.5"
          >
            <div className="rounded-2xl border border-indigo-400/30 bg-indigo-500/10 p-3 text-xs leading-relaxed text-slate-700 dark:text-indigo-200">
              Firebase credentials aren&apos;t set in <code className="font-mono">.env</code> yet, so Google login runs as a local profile now. Add your Firebase keys later in Settings for real Google OAuth!
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Gmail Address
              </label>
              <div className="relative">
                <Mail className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="email"
                  required
                  value={demoGmail}
                  onChange={(e) => setDemoGmail(e.target.value)}
                  placeholder="yourname@gmail.com"
                  className="w-full rounded-xl border border-slate-300/80 bg-white/80 py-2.5 pr-3 pl-10 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/8 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Display Name (optional)
              </label>
              <div className="relative">
                <UserIcon className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={demoName}
                  onChange={(e) => setDemoName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full rounded-xl border border-slate-300/80 bg-white/80 py-2.5 pr-3 pl-10 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/8 dark:text-white"
                />
              </div>
            </div>
            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowDemoGoogle(false)}
                className="flex-1 cursor-pointer rounded-xl border border-slate-300/80 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-100 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={busy}
                className="flex flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 shadow ring-1 ring-slate-200 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <GoogleIcon />}
                Continue
              </button>
            </div>
          </motion.form>
        ) : (
          <motion.div
            key={mode}
            initial={{ opacity: 0, x: -8 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 8 }}
            className="space-y-4"
          >
            {/* Google Sign-In Button */}
            {mode !== 'forgot' && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleClick}
                  disabled={busy}
                  className="flex w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-slate-300/80 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 shadow-sm transition hover:bg-slate-50 disabled:opacity-60 dark:border-white/15 dark:bg-white/95 dark:text-slate-900 dark:hover:bg-white"
                >
                  <GoogleIcon />
                  Continue with Google (Gmail)
                </button>
                <div className="flex items-center gap-3 text-[11px] font-medium tracking-wider text-slate-400 uppercase">
                  <div className="h-px flex-1 bg-slate-300/70 dark:bg-white/10" />
                  or with email
                  <div className="h-px flex-1 bg-slate-300/70 dark:bg-white/10" />
                </div>
              </>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              {mode === 'signup' && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Full Name
                  </label>
                  <div className="relative">
                    <UserIcon className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Surya"
                      className="w-full rounded-xl border border-slate-300/80 bg-white/80 py-2.5 pr-3 pl-10 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/8 dark:text-white"
                    />
                  </div>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full rounded-xl border border-slate-300/80 bg-white/80 py-2.5 pr-3 pl-10 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/8 dark:text-white"
                  />
                </div>
              </div>

              {mode !== 'forgot' && (
                <div>
                  <div className="mb-1 flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Password
                    </label>
                    {mode === 'signin' && (
                      <button
                        type="button"
                        onClick={() => {
                          setMode('forgot')
                          setError(null)
                        }}
                        className="cursor-pointer text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        Forgot?
                      </button>
                    )}
                  </div>
                  <div className="relative">
                    <Lock className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-xl border border-slate-300/80 bg-white/80 py-2.5 pr-10 pl-10 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/8 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-slate-400 hover:text-slate-600 dark:hover:text-white"
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                    >
                      {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-xl bg-rose-500/12 px-3 py-2.5 text-xs font-medium text-rose-700 ring-1 ring-rose-500/25 dark:text-rose-300">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{error}</span>
                </div>
              )}

              {notice && (
                <div className="flex items-start gap-2 rounded-xl bg-emerald-500/12 px-3 py-2.5 text-xs font-medium text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-300">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{notice}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-600 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 disabled:opacity-60"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <>
                    {mode === 'signin'
                      ? 'Sign In with Email'
                      : mode === 'signup'
                        ? 'Create Free Account'
                        : 'Send Reset Link'}
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>

              {mode === 'forgot' && (
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin')
                    setError(null)
                    setNotice(null)
                  }}
                  className="w-full cursor-pointer py-1.5 text-xs font-semibold text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                >
                  ← Back to Sign In
                </button>
              )}
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Instant Guest access */}
      {fullScreen && !showDemoGoogle && (
        <div className="mt-5 flex flex-col items-center gap-3 border-t border-slate-200/70 pt-4 text-center dark:border-white/10">
          <InstallButton variant="pill" />
          <button
            type="button"
            onClick={continueAsGuest}
            className="cursor-pointer text-xs font-semibold text-slate-600 transition hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300"
          >
            Explore instantly as Guest →
          </button>
        </div>
      )}
    </motion.div>
  )

  if (fullScreen) {
    return (
      <div className="safe-top flex min-h-screen items-center justify-center p-4">
        {card}
      </div>
    )
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.()
      }}
    >
      {card}
    </div>
  )
}
