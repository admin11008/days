import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Volume2, VolumeX } from 'lucide-react'
import {
  isIntroSoundEnabled,
  setIntroSoundEnabled,
  startIntroSound,
  type IntroAudioHandle,
} from '../lib/introSound'

interface IntroSplashProps {
  visible: boolean
  replayKey?: number
  onFinish: () => void
}

const TITLE_LETTERS = ['D', 'A', 'Y']
const TICKS = Array.from({ length: 12 }, (_, i) => i)

export function IntroSplash({ visible, replayKey = 0, onFinish }: IntroSplashProps) {
  const [exiting, setExiting] = useState(false)
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => isIntroSoundEnabled())
  const [audioState, setAudioState] = useState<'playing' | 'blocked' | 'muted'>(() =>
    isIntroSoundEnabled() ? 'blocked' : 'muted',
  )
  const audioRef = useRef<IntroAudioHandle | null>(null)
  const skipTimerRef = useRef<number | null>(null)
  const onFinishRef = useRef(onFinish)

  useEffect(() => {
    onFinishRef.current = onFinish
  }, [onFinish])

  useEffect(() => {
    if (!visible) {
      setExiting(false)
      audioRef.current?.stop()
      audioRef.current = null
      if (skipTimerRef.current !== null) {
        window.clearTimeout(skipTimerRef.current)
        skipTimerRef.current = null
      }
      return
    }

    setExiting(false)
    if (skipTimerRef.current !== null) {
      window.clearTimeout(skipTimerRef.current)
      skipTimerRef.current = null
    }

    const enabledNow = isIntroSoundEnabled()
    setSoundEnabled(enabledNow)
    audioRef.current?.stop()
    audioRef.current = startIntroSound(enabledNow, setAudioState)

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

    const totalMs = reduced ? 900 : 3500
    const exitTimer = window.setTimeout(() => setExiting(true), totalMs - 550)
    const doneTimer = window.setTimeout(() => {
      audioRef.current?.stop()
      audioRef.current = null
      onFinishRef.current()
    }, totalMs)

    return () => {
      window.clearTimeout(exitTimer)
      window.clearTimeout(doneTimer)
      if (skipTimerRef.current !== null) {
        window.clearTimeout(skipTimerRef.current)
        skipTimerRef.current = null
      }
      audioRef.current?.stop()
      audioRef.current = null
    }
  }, [visible, replayKey])

  // Automatically unlock Web Audio on first user interaction when autoplay was blocked
  useEffect(() => {
    if (!visible || !soundEnabled || audioState !== 'blocked') return
    const unlock = () => {
      void audioRef.current?.unlockAndPlay()
    }
    window.addEventListener('pointerdown', unlock, { once: true })
    window.addEventListener('keydown', unlock, { once: true })
    return () => {
      window.removeEventListener('pointerdown', unlock)
      window.removeEventListener('keydown', unlock)
    }
  }, [visible, soundEnabled, audioState])

  const handleSkip = () => {
    if (skipTimerRef.current !== null) return
    setExiting(true)
    audioRef.current?.stop()
    audioRef.current = null
    skipTimerRef.current = window.setTimeout(() => {
      skipTimerRef.current = null
      onFinishRef.current()
    }, 180)
  }

  const handleStageClick = () => {
    if (soundEnabled && audioState === 'blocked') {
      void audioRef.current?.unlockAndPlay()
      return
    }
    handleSkip()
  }

  const handleToggleSound = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation()
    if (!soundEnabled) {
      setSoundEnabled(true)
      setIntroSoundEnabled(true)
      audioRef.current?.stop()
      audioRef.current = startIntroSound(true, setAudioState)
      return
    }
    if (audioState === 'blocked') {
      void audioRef.current?.unlockAndPlay()
      return
    }
    setSoundEnabled(false)
    setIntroSoundEnabled(false)
    audioRef.current?.stop()
    audioRef.current = null
    setAudioState('muted')
  }

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          key={`day-cinema-intro-${replayKey}`}
          initial={{ opacity: 1 }}
          animate={exiting ? { opacity: 0, scale: 1.07 } : { opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 1.08 }}
          transition={{ duration: 0.62, ease: [0.22, 1, 0.36, 1] }}
          onClick={handleStageClick}
          className="fixed inset-0 z-[120] flex cursor-pointer items-center justify-center overflow-hidden bg-[#02040a] select-none"
          role="dialog"
          aria-label="Day — Live Time Studio opening intro"
        >
          {/* Ambient radial cinema glow */}
          <motion.div
            initial={{ opacity: 0, scale: 0.55 }}
            animate={{ opacity: [0, 0.75, 0.58], scale: [0.55, 1.05, 1.18] }}
            transition={{ duration: 3.1, ease: 'easeOut' }}
            className="pointer-events-none absolute h-[72vmax] w-[72vmax] rounded-full blur-[120px]"
            style={{
              background:
                'radial-gradient(circle, rgba(56,189,248,0.34) 0%, rgba(16,185,129,0.22) 32%, rgba(99,102,241,0.28) 58%, transparent 74%)',
            }}
          />

          {/* Subtle drifting starfield */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: [0, 0.55, 0.4] }}
            transition={{ duration: 2.6 }}
            className="starfield-overlay pointer-events-none absolute inset-0"
          />

          {/* Subtle cinema film-grain overlay */}
          <div className="cinema-grain pointer-events-none absolute inset-0 opacity-[0.06]" />

          {/* Cinematic letterbox bars sliding away at the end */}
          <motion.div
            initial={{ y: 0 }}
            animate={exiting ? { y: '-100%' } : { y: 0 }}
            transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] }}
            className="pointer-events-none absolute inset-x-0 top-0 h-[7vh] bg-black sm:h-[9vh]"
          />
          <motion.div
            initial={{ y: 0 }}
            animate={exiting ? { y: '100%' } : { y: 0 }}
            transition={{ duration: 0.55, ease: [0.76, 0, 0.24, 1] }}
            className="pointer-events-none absolute inset-x-0 bottom-0 h-[7vh] bg-black sm:h-[9vh]"
          />

          {/* Horizontal anamorphic lens flare sweep */}
          <motion.div
            initial={{ scaleX: 0, opacity: 0 }}
            animate={{
              scaleX: [0, 1.35, 0.85],
              opacity: [0, 0.95, 0],
            }}
            transition={{ duration: 1.55, times: [0, 0.42, 1], ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none absolute h-[2px] w-[92vw] max-w-4xl origin-center rounded-full"
            style={{
              background:
                'linear-gradient(90deg, transparent 0%, rgba(52,211,153,0.9) 25%, rgba(255,255,255,1) 50%, rgba(99,102,241,0.9) 75%, transparent 100%)',
              boxShadow: '0 0 28px 6px rgba(56,189,248,0.65)',
            }}
          />

          {/* Centerpiece Stage */}
          <div className="relative z-10 flex flex-col items-center px-6 text-center">
            {/* Precision Time Ring + Day Emblem */}
            <motion.div
              initial={{ opacity: 0, scale: 0.72 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.9, delay: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative mb-6 flex h-28 w-28 items-center justify-center sm:h-32 sm:w-32"
            >
              {/* Outer expanding pulse ring */}
              <motion.span
                initial={{ scale: 0.75, opacity: 0.85 }}
                animate={{ scale: 1.7, opacity: 0 }}
                transition={{ duration: 1.6, delay: 0.65, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 rounded-full border border-sky-400/50"
              />

              {/* Rotating radial halo */}
              <motion.svg
                viewBox="0 0 120 120"
                className="absolute inset-0 h-full w-full"
                initial={{ rotate: -25 }}
                animate={{ rotate: 12 }}
                transition={{ duration: 3.1, ease: [0.22, 1, 0.36, 1] }}
              >
                <defs>
                  <linearGradient id="introRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#34d399" />
                    <stop offset="50%" stopColor="#38bdf8" />
                    <stop offset="100%" stopColor="#6366f1" />
                  </linearGradient>
                </defs>

                {/* Drawing outer ring */}
                <motion.circle
                  cx="60"
                  cy="60"
                  r="54"
                  fill="none"
                  stroke="url(#introRingGrad)"
                  strokeWidth="2.5"
                  strokeLinecap="round"
                  initial={{ pathLength: 0, opacity: 0.2 }}
                  animate={{ pathLength: 1, opacity: 1 }}
                  transition={{ duration: 1.05, delay: 0.22, ease: [0.22, 1, 0.36, 1] }}
                />

                {/* 12 dial tick marks */}
                {TICKS.map((t) => {
                  const angle = (t * 30 * Math.PI) / 180
                  const inner = t % 3 === 0 ? 44 : 47
                  const outer = 50
                  return (
                    <motion.line
                      key={t}
                      x1={60 + inner * Math.sin(angle)}
                      y1={60 - inner * Math.cos(angle)}
                      x2={60 + outer * Math.sin(angle)}
                      y2={60 - outer * Math.cos(angle)}
                      stroke={t % 3 === 0 ? '#ffffff' : 'rgba(255,255,255,0.45)'}
                      strokeWidth={t % 3 === 0 ? '2' : '1.2'}
                      strokeLinecap="round"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      transition={{ duration: 0.25, delay: 0.55 + t * 0.03 }}
                    />
                  )
                })}
              </motion.svg>

              {/* Inner rounded Day badge with sweeping hands */}
              <motion.div
                initial={{ opacity: 0, scale: 0.6 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.65, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
                className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-600 shadow-[0_0_40px_rgba(56,189,248,0.45)] sm:h-18 sm:w-18"
              >
                <svg viewBox="0 0 64 64" className="h-11 w-11 sm:h-12 sm:w-12">
                  <circle cx="32" cy="32" r="20" fill="none" stroke="#fff" strokeWidth="4.2" />
                  {/* Hour hand */}
                  <motion.line
                    x1="32"
                    y1="32"
                    x2="32"
                    y2="20"
                    stroke="#fff"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    style={{ transformOrigin: '32px 32px' }}
                    initial={{ rotate: -140 }}
                    animate={{ rotate: 0 }}
                    transition={{ duration: 1.05, delay: 0.55, ease: [0.22, 1, 0.36, 1] }}
                  />
                  {/* Minute hand */}
                  <motion.line
                    x1="32"
                    y1="32"
                    x2="42"
                    y2="37"
                    stroke="#fff"
                    strokeWidth="4.2"
                    strokeLinecap="round"
                    style={{ transformOrigin: '32px 32px' }}
                    initial={{ rotate: -220 }}
                    animate={{ rotate: 0 }}
                    transition={{ duration: 1.25, delay: 0.58, ease: [0.22, 1, 0.36, 1] }}
                  />
                </svg>
              </motion.div>
            </motion.div>

            {/* Movie Title Letters: D A Y */}
            <div className="relative flex items-center justify-center overflow-hidden px-4 py-1">
              <motion.div
                initial={{ letterSpacing: '0.68em', opacity: 0 }}
                animate={{ letterSpacing: '0.26em', opacity: 1 }}
                transition={{ duration: 1.35, delay: 0.85, ease: [0.16, 1, 0.3, 1] }}
                className="cinema-title-shimmer flex pl-[0.26em] text-5xl font-black tracking-[0.26em] text-white sm:text-7xl"
              >
                {TITLE_LETTERS.map((ch, idx) => (
                  <motion.span
                    key={ch}
                    initial={{ opacity: 0, y: 36, filter: 'blur(10px)' }}
                    animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
                    transition={{
                      duration: 0.8,
                      delay: 0.88 + idx * 0.14,
                      ease: [0.16, 1, 0.3, 1],
                    }}
                    className="inline-block drop-shadow-[0_0_24px_rgba(56,189,248,0.45)]"
                  >
                    {ch}
                  </motion.span>
                ))}
              </motion.div>
            </div>

            {/* Expanding horizon rule */}
            <motion.div
              initial={{ scaleX: 0, opacity: 0 }}
              animate={{ scaleX: 1, opacity: 1 }}
              transition={{ duration: 0.85, delay: 1.55, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3 h-[1.5px] w-48 origin-center rounded-full sm:w-64"
              style={{
                background:
                  'linear-gradient(90deg, transparent 0%, rgba(52,211,153,0.95) 28%, rgba(255,255,255,0.95) 50%, rgba(99,102,241,0.95) 72%, transparent 100%)',
              }}
            />

            {/* Subtitle: LIVE TIME STUDIO */}
            <motion.p
              initial={{ opacity: 0, y: 12, letterSpacing: '0.6em' }}
              animate={{ opacity: 1, y: 0, letterSpacing: '0.38em' }}
              transition={{ duration: 0.9, delay: 1.72, ease: [0.22, 1, 0.36, 1] }}
              className="mt-3.5 pl-[0.38em] text-[11px] font-bold tracking-[0.38em] text-sky-100/85 uppercase sm:text-xs"
            >
              Live Time Studio
            </motion.p>
          </div>

          {/* Bottom-left cinematic sound toggle / autoplay unlock pill */}
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: soundEnabled && audioState === 'blocked' ? 1 : 0.78 }}
            whileHover={{ opacity: 1 }}
            transition={{ delay: 0.25 }}
            onClick={handleToggleSound}
            aria-label={
              !soundEnabled
                ? 'Unmute intro sound'
                : audioState === 'blocked'
                  ? 'Tap to enable intro sound'
                  : 'Mute intro sound'
            }
            className={`absolute left-5 bottom-[max(1.2rem,calc(env(safe-area-inset-bottom)+1rem))] z-20 inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[11px] font-semibold tracking-wider text-white uppercase ring-1 backdrop-blur-md transition sm:bottom-[calc(9vh+1rem)] ${
              soundEnabled && audioState === 'blocked'
                ? 'animate-pulse bg-sky-500/30 ring-sky-300/70 hover:bg-sky-500/45'
                : soundEnabled
                  ? 'bg-white/10 ring-white/25 hover:bg-white/20'
                  : 'bg-black/40 text-white/75 ring-white/15 hover:bg-white/15 hover:text-white'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <VolumeX className="h-3.5 w-3.5 shrink-0" />
            )}
            <span>
              {!soundEnabled
                ? 'Muted'
                : audioState === 'blocked'
                  ? 'Tap for Sound'
                  : 'Sound On'}
            </span>
          </motion.button>

          {/* Discreet Skip button */}
          <motion.button
            type="button"
            initial={{ opacity: 0 }}
            animate={{ opacity: 0.65 }}
            whileHover={{ opacity: 1 }}
            transition={{ delay: 0.9 }}
            onClick={(e) => {
              e.stopPropagation()
              handleSkip()
            }}
            className="absolute right-5 bottom-[max(1.2rem,calc(env(safe-area-inset-bottom)+1rem))] z-20 cursor-pointer rounded-full bg-white/10 px-3.5 py-1.5 text-[11px] font-semibold tracking-wider text-white uppercase ring-1 ring-white/20 backdrop-blur-md transition hover:bg-white/20 sm:bottom-[calc(9vh+1rem)]"
          >
            Skip
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
