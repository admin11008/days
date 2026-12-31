import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { Check, Moon, Palette, RotateCcw, Sun, Upload, X, Sparkles, Link2 } from 'lucide-react'
import { useTheme } from '../contexts/ThemeContext'
import { WALLPAPER_PRESETS } from '../lib/wallpapers'
import { sanitizeHttpUrl } from '../lib/security'

interface WallpaperDrawerProps {
  onClose: () => void
}

export function WallpaperDrawer({ onClose }: WallpaperDrawerProps) {
  const {
    mode,
    setMode,
    wallpaperId,
    setWallpaperId,
    customWallpaperUrl,
    setCustomWallpaperFromUrl,
    uploadCustomWallpaper,
    clearCustomWallpaper,
    wallpaperBlur,
    setWallpaperBlur,
    wallpaperDim,
    setWallpaperDim,
    animateBackground,
    setAnimateBackground,
  } = useTheme()

  const [urlDraft, setUrlDraft] = useState(
    customWallpaperUrl && customWallpaperUrl !== 'idb://custom' ? customWallpaperUrl : '',
  )
  const [wpError, setWpError] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const darkPresets = WALLPAPER_PRESETS.filter((w) => w.category === 'dark')
  const lightPresets = WALLPAPER_PRESETS.filter((w) => w.category === 'light')

  const handleUpload = async (file?: File) => {
    if (!file) return
    setWpError(null)
    try {
      await uploadCustomWallpaper(file)
    } catch (err) {
      setWpError(err instanceof Error ? err.message : 'Unsupported image file.')
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <motion.aside
        initial={{ x: '100%' }}
        animate={{ x: 0 }}
        exit={{ x: '100%' }}
        transition={{ type: 'spring', stiffness: 320, damping: 32 }}
        className="glass-panel-strong flex h-full w-full max-w-sm flex-col shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-4 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-pink-500 to-indigo-600 text-white shadow">
              <Palette className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 dark:text-white">
                Wallpaper Studio
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Customize theme &amp; live backgrounds
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl p-2 text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5">
          {/* Light / Dark Mode Switch */}
          <div>
            <p className="mb-2 text-[11px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
              Appearance
            </p>
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-900/6 p-1 dark:bg-white/8">
              <button
                type="button"
                onClick={() => setMode('light')}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                  mode === 'light'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Sun className="h-4 w-4 text-amber-500" />
                Light
              </button>
              <button
                type="button"
                onClick={() => setMode('dark')}
                className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl py-2.5 text-xs font-bold transition ${
                  mode === 'dark'
                    ? 'bg-slate-900 text-white shadow-sm dark:bg-white/20'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Moon className="h-4 w-4 text-indigo-400" />
                Dark
              </button>
            </div>
          </div>

          {/* Dark Wallpapers */}
          <div>
            <p className="mb-2.5 text-[11px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
              Dark Atmospheric Wallpapers
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {darkPresets.map((wp) => {
                const active = !customWallpaperUrl && wallpaperId === wp.id
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => setWallpaperId(wp.id, true)}
                    className={`group relative h-20 cursor-pointer overflow-hidden rounded-2xl text-left transition ${
                      active
                        ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-transparent'
                        : 'ring-1 ring-white/15 hover:scale-[1.02]'
                    }`}
                    style={{ background: wp.preview }}
                  >
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 to-transparent px-2.5 py-2">
                      <span className="truncate text-[11px] font-bold text-white">{wp.name}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-emerald-300" />}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Light Wallpapers */}
          <div>
            <p className="mb-2.5 text-[11px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
              Light Aesthetic Wallpapers
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              {lightPresets.map((wp) => {
                const active = !customWallpaperUrl && wallpaperId === wp.id
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => setWallpaperId(wp.id, true)}
                    className={`group relative h-20 cursor-pointer overflow-hidden rounded-2xl text-left transition ${
                      active
                        ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-transparent'
                        : 'ring-1 ring-slate-300/70 hover:scale-[1.02]'
                    }`}
                    style={{ background: wp.preview }}
                  >
                    <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-white/72 px-2.5 py-1.5 backdrop-blur-sm">
                      <span className="truncate text-[11px] font-bold text-slate-900">{wp.name}</span>
                      {active && <Check className="h-3.5 w-3.5 shrink-0 text-indigo-600" />}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Custom Wallpaper Upload / URL */}
          <div className="space-y-3 rounded-2xl border border-slate-200/70 bg-slate-900/4 p-4 dark:border-white/10 dark:bg-white/5">
            <p className="text-[11px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
              Custom Wallpaper
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-500"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Image
              </button>
              {customWallpaperUrl && (
                <button
                  type="button"
                  onClick={() => void clearCustomWallpaper()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-rose-500/15 px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-500/25 dark:text-rose-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Clear
                </button>
              )}
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/gif,image/webp,image/avif,image/heic"
                className="hidden"
                onChange={(e) => void handleUpload(e.target.files?.[0])}
              />
            </div>

            <div className="flex items-center gap-1.5">
              <div className="relative flex-1">
                <Link2 className="absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="Paste https:// wallpaper URL..."
                  className="w-full rounded-xl border border-slate-300/80 bg-white/80 py-1.5 pr-2 pl-8 text-xs text-slate-900 outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  setWpError(null)
                  if (!urlDraft.trim()) {
                    setCustomWallpaperFromUrl('')
                    return
                  }
                  const safe = sanitizeHttpUrl(urlDraft)
                  if (!safe) {
                    setWpError('Please enter a valid http(s) image URL.')
                    return
                  }
                  setCustomWallpaperFromUrl(safe)
                }}
                className="cursor-pointer rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white dark:bg-white dark:text-slate-900"
              >
                Apply
              </button>
            </div>
            {wpError && (
              <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-300">{wpError}</p>
            )}
          </div>

          {/* Sliders */}
          <div className="space-y-4">
            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Backdrop Dim</span>
                <span className="font-mono-num">{wallpaperDim}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={75}
                value={wallpaperDim}
                onChange={(e) => setWallpaperDim(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <span>Backdrop Blur</span>
                <span className="font-mono-num">{wallpaperBlur}px</span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                value={wallpaperBlur}
                onChange={(e) => setWallpaperBlur(Number(e.target.value))}
                className="w-full accent-indigo-500"
              />
            </div>

            <label className="flex cursor-pointer items-center justify-between rounded-xl bg-slate-900/5 px-3.5 py-2.5 dark:bg-white/6">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
                <Sparkles className="h-3.5 w-3.5 text-emerald-500" />
                Animate Ambient Glow
              </span>
              <input
                type="checkbox"
                checked={animateBackground}
                onChange={(e) => setAnimateBackground(e.target.checked)}
                className="h-4 w-4 accent-indigo-500"
              />
            </label>
          </div>
        </div>
      </motion.aside>
    </div>
  )
}
