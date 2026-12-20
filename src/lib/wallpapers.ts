import type { WallpaperPreset } from '../types'

export const WALLPAPER_PRESETS: WallpaperPreset[] = [
  {
    id: 'aurora-night',
    name: 'Aurora Night',
    category: 'dark',
    preview: 'linear-gradient(135deg, #060913 0%, #0f2942 42%, #134e4a 75%, #2e1065 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 80% 60% at 15% 10%, rgba(16, 185, 129, 0.34), transparent 60%), radial-gradient(ellipse 70% 55% at 85% 20%, rgba(56, 189, 248, 0.30), transparent 58%), radial-gradient(ellipse 75% 65% at 50% 95%, rgba(139, 92, 246, 0.32), transparent 60%), linear-gradient(160deg, #050811 0%, #0b1222 50%, #090d1a 100%)',
    overlayPattern: 'stars',
    glowOrbs: [
      { color: '#10b981', size: '44vw', top: '-12%', left: '-6%', opacity: 0.24 },
      { color: '#38bdf8', size: '40vw', top: '12%', left: '66%', opacity: 0.22 },
      { color: '#a855f7', size: '48vw', top: '55%', left: '22%', opacity: 0.2 },
    ],
  },
  {
    id: 'sunset-horizon',
    name: 'Sunset Horizon',
    category: 'dark',
    preview: 'linear-gradient(135deg, #1e1038 0%, #7c2d6e 40%, #ea580c 78%, #fbbf24 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 85% 55% at 75% 15%, rgba(251, 146, 60, 0.42), transparent 58%), radial-gradient(ellipse 75% 60% at 20% 25%, rgba(217, 70, 239, 0.32), transparent 60%), radial-gradient(ellipse 80% 65% at 55% 95%, rgba(244, 63, 94, 0.35), transparent 62%), linear-gradient(165deg, #120822 0%, #2b1038 48%, #3c1428 100%)',
    overlayPattern: 'stars',
    glowOrbs: [
      { color: '#f97316', size: '42vw', top: '-8%', left: '55%', opacity: 0.28 },
      { color: '#ec4899', size: '38vw', top: '38%', left: '-8%', opacity: 0.25 },
      { color: '#fbbf24', size: '32vw', top: '65%', left: '60%', opacity: 0.16 },
    ],
  },
  {
    id: 'cosmic-nebula',
    name: 'Cosmic Nebula',
    category: 'dark',
    preview: 'linear-gradient(135deg, #050514 0%, #1e1b4b 45%, #581c87 75%, #0ea5e9 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 70% 55% at 25% 20%, rgba(99, 102, 241, 0.38), transparent 60%), radial-gradient(ellipse 65% 55% at 80% 70%, rgba(236, 72, 153, 0.30), transparent 58%), radial-gradient(ellipse 60% 45% at 70% 15%, rgba(14, 165, 233, 0.28), transparent 55%), linear-gradient(160deg, #03030d 0%, #0d0c24 55%, #070918 100%)',
    overlayPattern: 'stars',
    glowOrbs: [
      { color: '#6366f1', size: '45vw', top: '0%', left: '10%', opacity: 0.26 },
      { color: '#ec4899', size: '40vw', top: '50%', left: '58%', opacity: 0.22 },
    ],
  },
  {
    id: 'misty-ocean',
    name: 'Misty Ocean',
    category: 'dark',
    preview: 'linear-gradient(135deg, #041c2c 0%, #0c4a6e 45%, #0e7490 78%, #2dd4bf 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 80% 60% at 80% 15%, rgba(45, 212, 191, 0.30), transparent 58%), radial-gradient(ellipse 75% 65% at 15% 80%, rgba(14, 165, 233, 0.34), transparent 60%), linear-gradient(165deg, #03111c 0%, #07263a 52%, #051c29 100%)',
    overlayPattern: 'grid',
    glowOrbs: [
      { color: '#2dd4bf', size: '42vw', top: '-10%', left: '55%', opacity: 0.22 },
      { color: '#0ea5e9', size: '46vw', top: '48%', left: '-10%', opacity: 0.24 },
    ],
  },
  {
    id: 'golden-ember',
    name: 'Golden Ember',
    category: 'dark',
    preview: 'linear-gradient(135deg, #17120c 0%, #451a03 45%, #b45309 80%, #fcd34d 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 75% 55% at 30% 15%, rgba(245, 158, 11, 0.32), transparent 60%), radial-gradient(ellipse 70% 60% at 80% 75%, rgba(217, 119, 6, 0.26), transparent 60%), linear-gradient(160deg, #0e0b08 0%, #1c130a 52%, #120c08 100%)',
    overlayPattern: 'stars',
    glowOrbs: [
      { color: '#f59e0b', size: '42vw', top: '-5%', left: '8%', opacity: 0.24 },
      { color: '#ef4444', size: '34vw', top: '58%', left: '62%', opacity: 0.16 },
    ],
  },
  {
    id: 'emerald-forest',
    name: 'Emerald Forest',
    category: 'dark',
    preview: 'linear-gradient(135deg, #041512 0%, #064e3b 45%, #0f766e 80%, #34d399 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 75% 55% at 70% 15%, rgba(52, 211, 153, 0.28), transparent 58%), radial-gradient(ellipse 80% 60% at 15% 85%, rgba(20, 184, 166, 0.26), transparent 60%), linear-gradient(160deg, #03100d 0%, #06211c 50%, #041614 100%)',
    overlayPattern: 'grid',
  },
  {
    id: 'nordic-slate',
    name: 'Nordic Slate',
    category: 'dark',
    preview: 'linear-gradient(135deg, #0b0f17 0%, #1e293b 50%, #334155 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 70% 50% at 20% 10%, rgba(148, 163, 184, 0.16), transparent 60%), radial-gradient(ellipse 65% 50% at 85% 85%, rgba(99, 102, 241, 0.16), transparent 60%), linear-gradient(160deg, #090c12 0%, #111827 55%, #0b0f19 100%)',
    overlayPattern: 'grid',
  },
  {
    id: 'pearl-silk',
    name: 'Pearl Silk',
    category: 'light',
    preview: 'linear-gradient(135deg, #f8fafc 0%, #e0e7ff 45%, #fce7f3 80%, #dbeafe 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 75% 55% at 15% 15%, rgba(129, 140, 248, 0.26), transparent 60%), radial-gradient(ellipse 70% 55% at 85% 20%, rgba(244, 114, 182, 0.22), transparent 58%), radial-gradient(ellipse 75% 60% at 50% 95%, rgba(56, 189, 248, 0.24), transparent 60%), linear-gradient(160deg, #f8fafc 0%, #f1f5f9 55%, #eef2ff 100%)',
    overlayPattern: 'grid-light',
  },
  {
    id: 'sakura-breeze',
    name: 'Sakura Breeze',
    category: 'light',
    preview: 'linear-gradient(135deg, #fff1f2 0%, #fecdd3 45%, #fed7aa 82%, #fdf2f8 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 75% 55% at 80% 15%, rgba(251, 113, 133, 0.26), transparent 60%), radial-gradient(ellipse 70% 55% at 18% 82%, rgba(253, 186, 116, 0.28), transparent 60%), linear-gradient(160deg, #fff7f8 0%, #fff1f2 52%, #fef2f2 100%)',
    overlayPattern: 'none',
  },
  {
    id: 'matcha-minimal',
    name: 'Matcha Minimal',
    category: 'light',
    preview: 'linear-gradient(135deg, #f0fdf4 0%, #bbf7d0 45%, #ccfbf1 82%, #fefce8 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 75% 55% at 20% 15%, rgba(52, 211, 153, 0.24), transparent 60%), radial-gradient(ellipse 75% 55% at 82% 80%, rgba(45, 212, 191, 0.22), transparent 60%), radial-gradient(ellipse 65% 45% at 75% 18%, rgba(253, 224, 71, 0.18), transparent 55%), linear-gradient(160deg, #f7fee7 0%, #f0fdf4 52%, #ecfdf5 100%)',
    overlayPattern: 'grid-light',
  },
  {
    id: 'sky-cloud',
    name: 'Sky Cloud',
    category: 'light',
    preview: 'linear-gradient(135deg, #eff6ff 0%, #bae6fd 48%, #ddd6fe 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 80% 55% at 18% 18%, rgba(56, 189, 248, 0.28), transparent 60%), radial-gradient(ellipse 70% 55% at 82% 78%, rgba(167, 139, 250, 0.24), transparent 60%), linear-gradient(160deg, #f0f9ff 0%, #e0f2fe 50%, #eef2ff 100%)',
    overlayPattern: 'none',
  },
  {
    id: 'pure-paper',
    name: 'Pure Paper',
    category: 'light',
    preview: 'linear-gradient(135deg, #ffffff 0%, #f1f5f9 100%)',
    backgroundStyle:
      'radial-gradient(ellipse 70% 50% at 50% 0%, rgba(148, 163, 184, 0.14), transparent 60%), linear-gradient(180deg, #ffffff 0%, #f4f6fa 100%)',
    overlayPattern: 'grid-light',
  },
]

export const CARD_COVER_GRADIENTS: Array<{ id: string; label: string; style: string }> = [
  { id: 'aurora-night', label: 'Aurora', style: 'linear-gradient(135deg, #0f172a 0%, #0f766e 52%, #4c1d95 100%)' },
  { id: 'sunset-horizon', label: 'Sunset', style: 'linear-gradient(135deg, #4a044e 0%, #be123c 48%, #ea580c 100%)' },
  { id: 'cosmic-nebula', label: 'Cosmic', style: 'linear-gradient(135deg, #1e1b4b 0%, #6d28d9 50%, #0284c7 100%)' },
  { id: 'misty-ocean', label: 'Ocean', style: 'linear-gradient(135deg, #082f49 0%, #0284c7 52%, #14b8a6 100%)' },
  { id: 'golden-ember', label: 'Amber', style: 'linear-gradient(135deg, #451a03 0%, #b45309 55%, #f59e0b 100%)' },
  { id: 'emerald-forest', label: 'Emerald', style: 'linear-gradient(135deg, #022c22 0%, #047857 52%, #10b981 100%)' },
  { id: 'sakura-breeze', label: 'Rose', style: 'linear-gradient(135deg, #881337 0%, #e11d48 52%, #fb7185 100%)' },
  { id: 'nordic-slate', label: 'Slate', style: 'linear-gradient(135deg, #0f172a 0%, #334155 55%, #64748b 100%)' },
]

export function getWallpaperById(id: string): WallpaperPreset {
  return WALLPAPER_PRESETS.find((w) => w.id === id) || WALLPAPER_PRESETS[0]
}
