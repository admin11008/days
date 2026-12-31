import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { getWallpaperById, WALLPAPER_PRESETS } from '../lib/wallpapers'
import type { WallpaperPreset } from '../types'
import { getMediaBlobUrl, saveMediaBlob, deleteMediaBlob } from '../lib/mediaDb'
import { sanitizeCssImageUrl, sanitizeHttpUrl, validateMediaUpload } from '../lib/security'

export type ThemeMode = 'dark' | 'light'

interface ThemeState {
  mode: ThemeMode
  wallpaperId: string
  customWallpaperUrl: string | null
  wallpaperBlur: number
  wallpaperDim: number
  animateBackground: boolean
}

interface ThemeContextValue extends ThemeState {
  activePreset: WallpaperPreset
  resolvedCustomUrl: string | null
  toggleMode: () => void
  setMode: (mode: ThemeMode) => void
  setWallpaperId: (id: string, autoMatchTheme?: boolean) => void
  setCustomWallpaperFromUrl: (url: string) => void
  uploadCustomWallpaper: (file: File) => Promise<void>
  clearCustomWallpaper: () => Promise<void>
  setWallpaperBlur: (val: number) => void
  setWallpaperDim: (val: number) => void
  setAnimateBackground: (val: boolean) => void
}

const STORAGE_KEY = 'days_theme_prefs_v1'
const CUSTOM_WP_KEY = 'global_custom_wallpaper'

const defaultState: ThemeState = {
  mode: 'dark',
  wallpaperId: 'aurora-night',
  customWallpaperUrl: null,
  wallpaperBlur: 0,
  wallpaperDim: 22,
  animateBackground: true,
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ThemeState>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (!raw) return defaultState
      const parsed = JSON.parse(raw) as Partial<ThemeState>
      return { ...defaultState, ...parsed }
    } catch {
      return defaultState
    }
  })

  const [blobWallpaperUrl, setBlobWallpaperUrl] = useState<string | null>(null)

  // Restore IndexedDB custom wallpaper if saved with sentinel
  useEffect(() => {
    let active = true
    if (state.customWallpaperUrl === 'idb://custom') {
      getMediaBlobUrl(CUSTOM_WP_KEY).then((url) => {
        if (active) setBlobWallpaperUrl(url)
      })
    } else {
      setBlobWallpaperUrl(null)
    }
    return () => {
      active = false
    }
  }, [state.customWallpaperUrl])

  // Apply Tailwind dark class + persist
  useEffect(() => {
    const root = document.documentElement
    if (state.mode === 'dark') {
      root.classList.add('dark')
    } else {
      root.classList.remove('dark')
    }
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', state.mode === 'dark' ? '#0b1222' : '#f1f5f9')
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
    } catch {
      // ignore storage errors
    }
  }, [state])

  const setMode = (mode: ThemeMode) => {
    setState((prev) => {
      // If current preset belongs to the opposite category and no custom image, pair with a tasteful matching wallpaper
      const current = getWallpaperById(prev.wallpaperId)
      let nextWp = prev.wallpaperId
      if (!prev.customWallpaperUrl && current.category !== mode) {
        nextWp = mode === 'dark' ? 'aurora-night' : 'pearl-silk'
      }
      return { ...prev, mode, wallpaperId: nextWp }
    })
  }

  const toggleMode = () => setMode(state.mode === 'dark' ? 'light' : 'dark')

  const setWallpaperId = (id: string, autoMatchTheme = true) => {
    const preset = WALLPAPER_PRESETS.find((w) => w.id === id)
    if (!preset) return
    setState((prev) => ({
      ...prev,
      wallpaperId: id,
      customWallpaperUrl: null,
      mode: autoMatchTheme ? preset.category : prev.mode,
    }))
  }

  const setCustomWallpaperFromUrl = (url: string) => {
    const trimmed = url.trim()
    if (!trimmed) {
      setState((prev) => ({ ...prev, customWallpaperUrl: null }))
      return
    }
    const safe = sanitizeHttpUrl(trimmed)
    if (!safe) return
    setState((prev) => ({ ...prev, customWallpaperUrl: safe }))
  }

  const uploadCustomWallpaper = async (file: File) => {
    const check = validateMediaUpload(file, { imageOnly: true })
    if (!check.ok) throw new Error(check.reason)
    await saveMediaBlob(CUSTOM_WP_KEY, file)
    const objUrl = await getMediaBlobUrl(CUSTOM_WP_KEY)
    setBlobWallpaperUrl(objUrl)
    setState((prev) => ({ ...prev, customWallpaperUrl: 'idb://custom' }))
  }

  const clearCustomWallpaper = async () => {
    await deleteMediaBlob(CUSTOM_WP_KEY)
    setBlobWallpaperUrl(null)
    setState((prev) => ({ ...prev, customWallpaperUrl: null }))
  }

  const activePreset = useMemo(() => getWallpaperById(state.wallpaperId), [state.wallpaperId])
  const resolvedCustomUrl =
    state.customWallpaperUrl === 'idb://custom'
      ? blobWallpaperUrl
      : sanitizeCssImageUrl(state.customWallpaperUrl)

  const value: ThemeContextValue = {
    ...state,
    activePreset,
    resolvedCustomUrl,
    toggleMode,
    setMode,
    setWallpaperId,
    setCustomWallpaperFromUrl,
    uploadCustomWallpaper,
    clearCustomWallpaper,
    setWallpaperBlur: (wallpaperBlur) => setState((p) => ({ ...p, wallpaperBlur })),
    setWallpaperDim: (wallpaperDim) => setState((p) => ({ ...p, wallpaperDim })),
    setAnimateBackground: (animateBackground) => setState((p) => ({ ...p, animateBackground })),
  }

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
