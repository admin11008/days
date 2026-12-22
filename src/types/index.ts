export type MediaKind = 'image' | 'video'

export interface MediaItem {
  id: string
  kind: MediaKind
  name: string
  mimeType: string
  size: number
  /** Key inside IndexedDB (for user-uploaded blobs) */
  storageKey?: string
  /** Optional external/remote URL (used for samples or linked media) */
  remoteUrl?: string
  /** True when a file is too large for free cloud sync and lives only on the uploading device */
  localOnly?: boolean
  createdAt: number
}

export type EmbedPlatform = 'youtube' | 'vimeo' | 'link'

export interface EmbedLink {
  id: string
  url: string
  platform: EmbedPlatform
  title: string
  subtitle?: string
  /** Video ID for YouTube or Vimeo */
  embedId?: string
  /** Auto-detected thumbnail URL (e.g. YouTube thumbnail) */
  thumbnailUrl?: string
}

export interface Folder {
  id: string
  name: string
  emoji: string
  color: string
  createdAt: number
}

export type RepeatFrequency =
  | 'none'
  | 'hourly'
  | 'daily'
  | 'weekdays'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'custom'

export type RepeatCustomUnit = 'hour' | 'day' | 'week' | 'month' | 'year'

export interface RepeatRule {
  frequency: RepeatFrequency
  /** Used when frequency === 'custom' (1..365) */
  interval?: number
  /** Used when frequency === 'custom' */
  unit?: RepeatCustomUnit
  /** Optional days of week (0 = Sun .. 6 = Sat) for custom weekly repeat */
  weekdays?: number[]
}

export interface ReminderOffset {
  id: string
  /** Minutes before the target date/time (0 = exact time, 1440 = 1 day before, etc.) */
  minutesBefore: number
}

export interface NotificationPrefs {
  enabled: boolean
  sound: boolean
  vibrate: boolean
  requireInteraction: boolean
  /** Default reminder offsets (minutesBefore) applied to new moments */
  defaultReminders: number[]
}

export interface MomentItem {
  id: string
  title: string
  details: string
  /** ISO string (local or full ISO with timezone) representing target date & time */
  targetDate: string
  /** Whether the user intentionally picked a specific time */
  includeTime: boolean
  /** Optional start date for progress bar calculation */
  startDate?: string
  /** Optional recurrence rule */
  repeat?: RepeatRule | null
  /** Optional reminders (minutes before target / next occurrence) */
  reminders?: ReminderOffset[]
  folderId: string | null
  pinned: boolean
  /** Optional cover style: wallpaper preset ID, 'media:<id>', 'embed:<id>', 'url:<url>', or undefined (auto) */
  cover?: string
  /** Optional accent color */
  accentColor?: string
  media: MediaItem[]
  links: EmbedLink[]
  tags: string[]
  createdAt: number
  updatedAt: number
}

export type ViewMode = 'grid' | 'feed' | 'list' | 'table' | 'timeline' | 'calendar'

export type SmartFilter = 'all' | 'upcoming' | 'past' | 'today' | 'pinned' | 'media'

export type MediaFilter = 'all' | 'photos' | 'videos' | 'youtube' | 'links'

export type SortOption =
  | 'closest'
  | 'soonest-future'
  | 'recent-past'
  | 'most-days'
  | 'title-asc'
  | 'title-desc'
  | 'updated-desc'
  | 'created-desc'

export interface WallpaperPreset {
  id: string
  name: string
  category: 'dark' | 'light'
  preview: string
  backgroundStyle: string
  overlayPattern?: 'stars' | 'grid' | 'grid-light' | 'none'
  glowOrbs?: Array<{
    color: string
    size: string
    top: string
    left: string
    opacity: number
  }>
}

export interface UserProfile {
  uid: string
  email: string
  displayName: string
  photoURL?: string
  provider: 'google' | 'password' | 'guest'
  isLocalDemo: boolean
}
