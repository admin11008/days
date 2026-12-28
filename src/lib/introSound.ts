// Procedural cinematic movie-title bumper audio using Web Audio API
// Zero external audio files required — works instantly & offline.

export const INTRO_SOUND_KEY = 'day_intro_sound_enabled_v1'

export function isIntroSoundEnabled(): boolean {
  try {
    const raw = localStorage.getItem(INTRO_SOUND_KEY)
    return raw !== 'false'
  } catch {
    return true
  }
}

export function setIntroSoundEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(INTRO_SOUND_KEY, enabled ? 'true' : 'false')
  } catch {
    // ignore storage errors
  }
}

export interface IntroAudioHandle {
  /** 'playing' if AudioContext is running, 'blocked' if browser blocked autoplay */
  getState: () => 'playing' | 'blocked' | 'muted'
  /** Attempt to unlock & play (call on user tap/gesture) */
  unlockAndPlay: () => Promise<boolean>
  /** Smoothly fade out and release resources */
  stop: () => void
}

function createNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const sampleRate = ctx.sampleRate
  const length = Math.floor(sampleRate * durationSec)
  const buffer = ctx.createBuffer(1, length, sampleRate)
  const data = buffer.getChannelData(0)
  let lastOut = 0
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1
    // Gentle pink-ish noise filter for cinematic air/whoosh
    data[i] = (lastOut + 0.04 * white) / 1.04
    lastOut = data[i]
    data[i] *= 2.8
  }
  return buffer
}

function scheduleCinemaScore(ctx: AudioContext, master: GainNode): void {
  const t0 = ctx.currentTime + 0.02

  // 1. Deep IMAX-style sub-bass swell (C2 + G2)
  const subNotes = [65.41, 98.0, 130.81]
  subNotes.forEach((freq, idx) => {
    const osc = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const gain = ctx.createGain()

    osc.type = idx === 0 ? 'sine' : 'triangle'
    osc.frequency.setValueAtTime(freq * 0.96, t0)
    osc.frequency.exponentialRampToValueAtTime(freq, t0 + 0.65)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(120, t0)
    filter.frequency.exponentialRampToValueAtTime(420, t0 + 1.3)
    filter.frequency.exponentialRampToValueAtTime(150, t0 + 3.1)

    const peak = idx === 0 ? 0.24 : idx === 1 ? 0.11 : 0.07
    gain.gain.setValueAtTime(0.0001, t0)
    gain.gain.exponentialRampToValueAtTime(peak, t0 + 0.85)
    gain.gain.exponentialRampToValueAtTime(peak * 0.72, t0 + 1.95)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 3.15)

    osc.connect(filter)
    filter.connect(gain)
    gain.connect(master)

    osc.start(t0)
    osc.stop(t0 + 3.25)
  })

  // 2. Anamorphic lens flare air whoosh
  try {
    const noise = ctx.createBufferSource()
    noise.buffer = createNoiseBuffer(ctx, 2.0)

    const bp = ctx.createBiquadFilter()
    bp.type = 'bandpass'
    bp.Q.setValueAtTime(2.1, t0)
    bp.frequency.setValueAtTime(260, t0 + 0.05)
    bp.frequency.exponentialRampToValueAtTime(2100, t0 + 0.95)
    bp.frequency.exponentialRampToValueAtTime(620, t0 + 1.75)

    const nGain = ctx.createGain()
    nGain.gain.setValueAtTime(0.0001, t0 + 0.05)
    nGain.gain.exponentialRampToValueAtTime(0.11, t0 + 0.62)
    nGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.85)

    noise.connect(bp)
    bp.connect(nGain)
    nGain.connect(master)

    noise.start(t0 + 0.05)
    noise.stop(t0 + 1.95)
  } catch {
    // ignore noise buffer issues
  }

  // 3. Precision watch ticks synced to sweeping clock ring
  const tickTimes = [0.42, 0.72, 1.02]
  tickTimes.forEach((offset, idx) => {
    const tk = t0 + offset
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(idx % 2 === 0 ? 1850 : 1480, tk)
    osc.frequency.exponentialRampToValueAtTime(520, tk + 0.03)

    g.gain.setValueAtTime(0.0001, tk)
    g.gain.exponentialRampToValueAtTime(0.085, tk + 0.004)
    g.gain.exponentialRampToValueAtTime(0.0001, tk + 0.055)

    osc.connect(g)
    g.connect(master)
    osc.start(tk)
    osc.stop(tk + 0.07)
  })

  // 4. Hero movie-title chord hit & shimmering glass bloom (C major add9 / maj7)
  const chord = [
    { freq: 261.63, delay: 1.05, peak: 0.11 }, // C4
    { freq: 392.0, delay: 1.12, peak: 0.1 },   // G4
    { freq: 523.25, delay: 1.18, peak: 0.08 }, // C5
    { freq: 587.33, delay: 1.28, peak: 0.075 },// D5
    { freq: 659.25, delay: 1.38, peak: 0.07 }, // E5
    { freq: 987.77, delay: 1.56, peak: 0.045 },// B5 crystalline tail
  ]

  chord.forEach(({ freq, delay, peak }) => {
    const start = t0 + delay
    const osc = ctx.createOscillator()
    const shimmer = ctx.createOscillator()
    const filter = ctx.createBiquadFilter()
    const g = ctx.createGain()

    osc.type = 'sine'
    osc.frequency.setValueAtTime(freq, start)

    shimmer.type = 'triangle'
    shimmer.frequency.setValueAtTime(freq * 2, start)

    filter.type = 'lowpass'
    filter.frequency.setValueAtTime(2800, start)
    filter.frequency.exponentialRampToValueAtTime(900, start + 1.8)

    const sg = ctx.createGain()
    sg.gain.setValueAtTime(0.18, start)

    g.gain.setValueAtTime(0.0001, start)
    g.gain.exponentialRampToValueAtTime(peak, start + 0.14)
    g.gain.exponentialRampToValueAtTime(peak * 0.55, start + 0.9)
    g.gain.exponentialRampToValueAtTime(0.0001, start + 1.85)

    osc.connect(filter)
    shimmer.connect(sg)
    sg.connect(filter)
    filter.connect(g)
    g.connect(master)

    osc.start(start)
    shimmer.start(start)
    osc.stop(start + 1.95)
    shimmer.stop(start + 1.95)
  })
}

export function startIntroSound(
  enabled: boolean,
  onStateChange?: (state: 'playing' | 'blocked' | 'muted') => void,
): IntroAudioHandle {
  let stopped = false
  let scheduled = false
  let ctx: AudioContext | null = null
  let master: GainNode | null = null
  let state: 'playing' | 'blocked' | 'muted' = enabled ? 'blocked' : 'muted'

  const setState = (next: 'playing' | 'blocked' | 'muted') => {
    state = next
    onStateChange?.(next)
  }

  const ensureContext = () => {
    if (ctx) return ctx
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return null
    ctx = new AudioCtx()
    master = ctx.createGain()
    master.gain.setValueAtTime(0.85, ctx.currentTime)
    master.connect(ctx.destination)
    return ctx
  }

  const playNow = async (): Promise<boolean> => {
    if (stopped || !enabled) {
      setState('muted')
      return false
    }
    try {
      const c = ensureContext()
      if (!c || !master) {
        setState('blocked')
        return false
      }
      if (c.state === 'suspended') {
        await c.resume().catch(() => undefined)
      }
      if (stopped) return false
      if (c.state === 'running') {
        if (!scheduled) {
          scheduled = true
          scheduleCinemaScore(c, master)
        }
        setState('playing')
        return true
      }
      setState('blocked')
      return false
    } catch {
      setState('blocked')
      return false
    }
  }

  if (enabled) {
    void playNow()
  } else {
    setState('muted')
  }

  const stop = () => {
    if (stopped) return
    stopped = true
    if (ctx && master) {
      try {
        const now = ctx.currentTime
        master.gain.cancelScheduledValues(now)
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), now)
        master.gain.exponentialRampToValueAtTime(0.0001, now + 0.16)
        const closingCtx = ctx
        window.setTimeout(() => {
          void closingCtx.close().catch(() => undefined)
        }, 220)
      } catch {
        void ctx.close().catch(() => undefined)
      }
    }
    ctx = null
    master = null
  }

  return {
    getState: () => state,
    unlockAndPlay: playNow,
    stop,
  }
}
