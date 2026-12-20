import type { Folder, MomentItem } from '../types'

export const FOLDER_COLORS = [
  '#10b981', // emerald
  '#38bdf8', // sky
  '#6366f1', // indigo
  '#a855f7', // purple
  '#ec4899', // pink
  '#f43f5e', // rose
  '#f97316', // orange
  '#f59e0b', // amber
  '#14b8a6', // teal
  '#64748b', // slate
]

export const FOLDER_EMOJIS = [
  '✨', '🎯', '✈️', '🎉', '🎬', '💼', '❤️', '🎓', '🏡', '🎵',
  '🚀', '📸', '🏆', '🌙', '🌊', '🔥', '📚', '🎮', '🌿', '⭐',
]

/** IDs of the old built-in example data, removed automatically from existing workspaces */
export const LEGACY_SEED_MOMENT_IDS = new Set([
  'moment-new-year',
  'moment-costa-rica',
  'moment-app-launch',
  'moment-film-night',
  'moment-graduation',
  'moment-fitness-streak',
])

export const LEGACY_SEED_FOLDER_IDS = new Set([
  'folder-milestones',
  'folder-travel',
  'folder-watch',
  'folder-projects',
])

/** New workspaces start completely empty (no example data) */
export function createSeedFolders(): Folder[] {
  return []
}

export function createSeedMoments(): MomentItem[] {
  return []
}
