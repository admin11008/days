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

/** IDs of the built-in example data (kept for Guest mode, stripped from real user accounts) */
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

/** Real user accounts start empty; Guest mode gets rich example data */
export function createSeedFolders(): Folder[] {
  return []
}

export function createSeedMoments(): MomentItem[] {
  return []
}

export function createGuestSeedFolders(): Folder[] {
  const now = Date.now()
  return [
    { id: 'folder-milestones', name: 'Life Milestones', emoji: '🎉', color: '#a855f7', createdAt: now - 500000 },
    { id: 'folder-travel', name: 'Travel & Trips', emoji: '✈️', color: '#38bdf8', createdAt: now - 400000 },
    { id: 'folder-watch', name: 'Watch & Inspire', emoji: '🎬', color: '#f43f5e', createdAt: now - 300000 },
    { id: 'folder-projects', name: 'Projects & Goals', emoji: '🚀', color: '#10b981', createdAt: now - 200000 },
  ]
}

export function createGuestSeedMoments(): MomentItem[] {
  const now = new Date()
  const addDays = (days: number, hour = 10, min = 0) => {
    const d = new Date(now)
    d.setDate(d.getDate() + days)
    d.setHours(hour, min, 0, 0)
    return d.toISOString()
  }

  const nextYear = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0, 0).toISOString()
  const ts = Date.now()

  return [
    {
      id: 'moment-new-year',
      title: `New Year ${now.getFullYear() + 1} Countdown`,
      details:
        'Midnight celebration with family & friends! Goals list ready, playlist queued, and fireworks spot booked on the terrace.',
      targetDate: nextYear,
      includeTime: true,
      startDate: new Date(now.getFullYear(), 0, 1, 0, 0, 0, 0).toISOString(),
      folderId: 'folder-milestones',
      pinned: true,
      cover: 'cosmic-nebula',
      accentColor: '#a855f7',
      media: [],
      links: [
        {
          id: 'link-ny-yt',
          url: 'https://www.youtube.com/watch?v=4xDzrJKXOOY',
          platform: 'youtube',
          embedId: '4xDzrJKXOOY',
          title: 'Synthwave Lofi Countdown Radio',
          subtitle: 'youtube.com',
          thumbnailUrl: 'https://img.youtube.com/vi/4xDzrJKXOOY/hqdefault.jpg',
        },
      ],
      tags: ['celebration', String(now.getFullYear() + 1), 'goals'],
      createdAt: ts - 900000,
      updatedAt: ts - 900000,
    },
    {
      id: 'moment-costa-rica',
      title: 'Dream Nature Escape Trip',
      details:
        'Flights, eco-lodge stays, and waterfall hike checklist. Packing camera gear, drone, and trail shoes for a 10-day adventure!',
      targetDate: addDays(42, 6, 30),
      includeTime: true,
      startDate: addDays(-18, 9, 0),
      folderId: 'folder-travel',
      pinned: true,
      cover: 'embed:link-cr-yt',
      accentColor: '#38bdf8',
      media: [],
      links: [
        {
          id: 'link-cr-yt',
          url: 'https://www.youtube.com/watch?v=LXb3EKWsInQ',
          platform: 'youtube',
          embedId: 'LXb3EKWsInQ',
          title: 'Costa Rica in 4K 60fps HDR',
          subtitle: 'youtube.com',
          thumbnailUrl: 'https://img.youtube.com/vi/LXb3EKWsInQ/hqdefault.jpg',
        },
        {
          id: 'link-cr-map',
          url: 'https://www.google.com/maps',
          platform: 'link',
          title: 'Saved Trip Route & Map',
          subtitle: 'google.com',
          thumbnailUrl: 'https://www.google.com/s2/favicons?domain=google.com&sz=128',
        },
      ],
      tags: ['travel', 'nature', 'bucket-list'],
      createdAt: ts - 800000,
      updatedAt: ts - 700000,
    },
    {
      id: 'moment-app-launch',
      title: 'First Major Project Launch Day',
      details:
        'The unforgettable day our project went live to real users! Looking back at how many days, hours, and seconds we have grown since then.',
      targetDate: addDays(-127, 14, 15),
      includeTime: true,
      folderId: 'folder-projects',
      pinned: false,
      cover: 'aurora-night',
      accentColor: '#10b981',
      media: [],
      links: [
        {
          id: 'link-launch-gh',
          url: 'https://github.com',
          platform: 'link',
          title: 'Project Repository & Changelog',
          subtitle: 'github.com',
          thumbnailUrl: 'https://www.google.com/s2/favicons?domain=github.com&sz=128',
        },
      ],
      tags: ['milestone', 'launch', 'work'],
      createdAt: ts - 600000,
      updatedAt: ts - 500000,
    },
    {
      id: 'moment-film-night',
      title: 'Weekend Cinema Marathon',
      details:
        'Watchlist featuring animated classics, cozy snacks, and surround sound setup. Saved the full feature preview right here in YouTube format.',
      targetDate: addDays(5, 20, 0),
      includeTime: true,
      folderId: 'folder-watch',
      pinned: false,
      cover: 'embed:link-bbb-yt',
      accentColor: '#f43f5e',
      media: [],
      links: [
        {
          id: 'link-bbb-yt',
          url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ',
          platform: 'youtube',
          embedId: 'aqz-KE-bpKQ',
          title: 'Big Buck Bunny 60fps 4K Feature',
          subtitle: 'youtube.com',
          thumbnailUrl: 'https://img.youtube.com/vi/aqz-KE-bpKQ/hqdefault.jpg',
        },
      ],
      tags: ['movie', 'weekend'],
      createdAt: ts - 450000,
      updatedAt: ts - 400000,
    },
    {
      id: 'moment-graduation',
      title: 'Graduation & Golden Memory',
      details:
        'Throwback to the proudest day — celebrating years of late nights, lifelong friendships, and stepping into a new chapter.',
      targetDate: addDays(-542, 11, 0),
      includeTime: true,
      folderId: 'folder-milestones',
      pinned: false,
      cover: 'golden-ember',
      accentColor: '#f59e0b',
      media: [],
      links: [],
      tags: ['memory', 'family'],
      createdAt: ts - 350000,
      updatedAt: ts - 350000,
    },
    {
      id: 'moment-fitness-streak',
      title: 'Daily Fitness Habit Started',
      details:
        'Started waking up early for morning walks, strength training, and clean nutrition. Tracking every single day & hour elapsed!',
      targetDate: addDays(-34, 6, 0),
      includeTime: true,
      folderId: 'folder-projects',
      pinned: false,
      cover: 'emerald-forest',
      accentColor: '#10b981',
      media: [],
      links: [],
      tags: ['health', 'streak'],
      createdAt: ts - 200000,
      updatedAt: ts - 200000,
    },
  ]
}
