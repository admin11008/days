import { useCallback, useEffect, useRef, useState } from 'react'
import {
  collection,
  deleteDoc,
  doc,
  getDocsFromServer,
  onSnapshot,
  setDoc,
  writeBatch,
} from 'firebase/firestore'
import type { Folder, MomentItem } from '../types'
import {
  createGuestSeedFolders,
  createGuestSeedMoments,
  createSeedFolders,
  createSeedMoments,
  LEGACY_SEED_FOLDER_IDS,
  LEGACY_SEED_MOMENT_IDS,
} from '../lib/seedData'
import { deleteMediaBlob, deleteMediaFromCloud, ensureMediaInCloud } from '../lib/mediaDb'
import { sanitizeReminders } from '../lib/notifications'
import {
  MAX_JSON_IMPORT_BYTES,
  SAFE_IMAGE_MIME_TYPES,
  SAFE_VIDEO_MIME_TYPES,
  sanitizeFilename,
  sanitizeHttpUrl,
  sanitizeTags,
} from '../lib/security'
import { db } from '../lib/firebase'

interface WorkspaceData {
  folders: Folder[]
  moments: MomentItem[]
}

export type SyncStatus = 'local' | 'syncing' | 'live' | 'offline' | 'error'

const GUEST_UID = 'guest_workspace'

function getStorageKey(uid: string) {
  return `days_workspace_v1_${uid}`
}

function loadWorkspace(uid: string): WorkspaceData {
  const isGuest = uid === GUEST_UID
  try {
    const raw = localStorage.getItem(getStorageKey(uid))
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceData>
      if (Array.isArray(parsed.folders) && Array.isArray(parsed.moments)) {
        if (isGuest) {
          if (parsed.moments.length > 0 || parsed.folders.length > 0) {
            return { folders: parsed.folders, moments: parsed.moments }
          }
          return {
            folders: createGuestSeedFolders(),
            moments: createGuestSeedMoments(),
          }
        }
        const moments = parsed.moments.filter((m) => !LEGACY_SEED_MOMENT_IDS.has(m.id))
        const folders = parsed.folders.filter(
          (f) => !LEGACY_SEED_FOLDER_IDS.has(f.id) || moments.some((m) => m.folderId === f.id),
        )
        return { folders, moments }
      }
    }
  } catch {
    // ignore corrupt storage
  }
  if (isGuest) {
    return {
      folders: createGuestSeedFolders(),
      moments: createGuestSeedMoments(),
    }
  }
  return {
    folders: createSeedFolders(),
    moments: createSeedMoments(),
  }
}

/** Firestore rejects `undefined` values, so strip them recursively */
function stripUndefined<T>(obj: T): T {
  if (Array.isArray(obj)) {
    return obj.map((item) => stripUndefined(item)) as unknown as T
  }
  if (obj && typeof obj === 'object') {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(obj)) {
      if (v !== undefined) out[k] = stripUndefined(v)
    }
    return out as T
  }
  return obj
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d{1,9})?(Z|[+-]\d{2}:\d{2})?)?$/

function normalizeIsoDate(val: unknown, fallback?: string): string | undefined {
  if (typeof val === 'string' && val.length <= 64 && ISO_DATE_RE.test(val)) return val
  if (typeof val === 'string' && val.trim()) {
    const d = new Date(val)
    if (!Number.isNaN(d.getTime())) return d.toISOString()
  }
  return fallback
}

const REPEAT_FREQS = new Set(['none', 'hourly', 'daily', 'weekdays', 'weekly', 'monthly', 'yearly', 'custom'])
const REPEAT_UNITS = new Set(['hour', 'day', 'week', 'month', 'year'])

function sanitizeRepeat(repeat: MomentItem['repeat']): MomentItem['repeat'] {
  if (!repeat || typeof repeat !== 'object' || !REPEAT_FREQS.has(repeat.frequency)) return null
  if (repeat.frequency === 'none') return null
  const out: NonNullable<MomentItem['repeat']> = { frequency: repeat.frequency }
  if (repeat.frequency === 'custom') {
    out.interval = Math.max(1, Math.min(365, Math.floor(Number(repeat.interval) || 1)))
    out.unit = repeat.unit && REPEAT_UNITS.has(repeat.unit) ? repeat.unit : 'day'
    if (out.unit === 'week' && Array.isArray(repeat.weekdays)) {
      const cleanedDays = Array.from(new Set(repeat.weekdays))
        .map((d) => Math.floor(Number(d)))
        .filter((d) => Number.isFinite(d) && d >= 0 && d <= 6)
        .sort((a, b) => a - b)
      if (cleanedDays.length > 0) out.weekdays = cleanedDays.slice(0, 7)
    }
  }
  return out
}

function sanitizeCover(cover: unknown): string | undefined {
  if (typeof cover !== 'string') return undefined
  const trimmed = cover.trim()
  if (!trimmed || trimmed.length > 2048) return undefined
  if (trimmed.startsWith('url:')) {
    const safeUrl = sanitizeHttpUrl(trimmed.slice(4), 2040)
    return safeUrl && !/["'\\)\s]/.test(safeUrl) ? `url:${safeUrl}` : undefined
  }
  return /^[a-zA-Z0-9:_-]{1,160}$/.test(trimmed) ? trimmed : undefined
}

function sanitizeMediaList(raw: unknown): MomentItem['media'] {
  if (!Array.isArray(raw)) return []
  return raw
    .filter((item): item is MomentItem['media'][number] => {
      if (!item || typeof item !== 'object') return false
      const kind = (item as { kind?: unknown }).kind
      const mime = String((item as { mimeType?: unknown }).mimeType || '').toLowerCase()
      if (kind === 'image' && !SAFE_IMAGE_MIME_TYPES.has(mime)) return false
      if (kind === 'video' && !SAFE_VIDEO_MIME_TYPES.has(mime)) return false
      return kind === 'image' || kind === 'video'
    })
    .slice(0, 100)
    .map((item) => ({
      ...item,
      id: String(item.id || crypto.randomUUID()).slice(0, 128),
      name: sanitizeFilename(item.name || 'media'),
      mimeType: String(item.mimeType || '').toLowerCase().slice(0, 100),
      size: Math.max(0, Math.min(50 * 1024 * 1024, Math.floor(Number(item.size) || 0))),
      ...(item.remoteUrl ? { remoteUrl: sanitizeHttpUrl(item.remoteUrl) ?? undefined } : {}),
      createdAt: Number.isFinite(item.createdAt) ? Math.floor(item.createdAt) : Date.now(),
    }))
}

function sanitizeLinksList(raw: unknown): MomentItem['links'] {
  if (!Array.isArray(raw)) return []
  const out: MomentItem['links'] = []
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const l = item as Partial<MomentItem['links'][number]>
    const safeUrl = sanitizeHttpUrl(l.url)
    if (!safeUrl) continue
    const platform = l.platform === 'youtube' || l.platform === 'vimeo' ? l.platform : 'link'
    const embedId =
      typeof l.embedId === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(l.embedId)
        ? l.embedId
        : undefined
    const safeThumb = l.thumbnailUrl ? sanitizeHttpUrl(l.thumbnailUrl) ?? undefined : undefined
    out.push({
      id: String(l.id || crypto.randomUUID()).slice(0, 128),
      url: safeUrl,
      platform,
      ...(embedId ? { embedId } : {}),
      title: String(l.title || safeUrl).slice(0, 200),
      ...(l.subtitle ? { subtitle: String(l.subtitle).slice(0, 120) } : {}),
      ...(safeThumb ? { thumbnailUrl: safeThumb } : {}),
    })
    if (out.length >= 100) break
  }
  return out
}

/** Normalize moment payload to guarantee strict Firestore schema compatibility */
function sanitizeMomentForCloud(m: MomentItem): MomentItem {
  const safeTarget = normalizeIsoDate(m.targetDate, new Date().toISOString())!
  const safeStart = normalizeIsoDate(m.startDate)
  const safeFolder = typeof m.folderId === 'string' && m.folderId.trim().length > 0 ? m.folderId.trim().slice(0, 128) : null
  const safeAccent = typeof m.accentColor === 'string' && m.accentColor.trim().length > 0 ? m.accentColor.trim().slice(0, 32) : undefined
  const safeCover = sanitizeCover(m.cover)
  const safeRepeat = sanitizeRepeat(m.repeat)
  const safeReminders = sanitizeReminders(m.reminders)

  const cleaned = stripUndefined({
    id: String(m.id || crypto.randomUUID()).slice(0, 128),
    title: String(m.title || 'Untitled').trim().slice(0, 200) || 'Untitled',
    details: String(m.details ?? '').slice(0, 10000),
    targetDate: safeTarget,
    includeTime: Boolean(m.includeTime),
    ...(safeStart ? { startDate: safeStart } : {}),
    ...(safeRepeat ? { repeat: safeRepeat } : { repeat: null }),
    ...(safeReminders.length > 0 ? { reminders: safeReminders } : { reminders: [] }),
    folderId: safeFolder,
    pinned: Boolean(m.pinned),
    ...(safeCover !== undefined ? { cover: safeCover } : {}),
    ...(safeAccent ? { accentColor: safeAccent } : {}),
    media: sanitizeMediaList(m.media),
    links: sanitizeLinksList(m.links),
    tags: sanitizeTags(m.tags),
    createdAt: Number.isFinite(m.createdAt) ? Math.floor(m.createdAt) : Date.now(),
    updatedAt: Number.isFinite(m.updatedAt) ? Math.floor(m.updatedAt) : Date.now(),
  })
  return cleaned as MomentItem
}

function sanitizeFolderForCloud(f: Folder): Folder {
  return {
    id: f.id,
    name: String(f.name || 'Folder').slice(0, 100),
    emoji: String(f.emoji || '📁').slice(0, 16),
    color: String(f.color || '#6366f1').slice(0, 32),
    createdAt: Number.isFinite(f.createdAt) ? f.createdAt : Date.now(),
  }
}

function formatSyncError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (import.meta.env.DEV) console.error('[Day Firestore Sync]', err)
  if (msg.includes('permission-denied')) {
    return 'Cloud sync permission denied. Please sign out and sign in again.'
  }
  if (msg.includes('invalid-argument')) {
    return 'A moment could not be synced (invalid field format).'
  }
  if (msg.includes('unavailable') || msg.includes('network')) {
    return 'Cloud sync temporarily offline. Changes will sync when back online.'
  }
  return 'Cloud sync failed. Please try again.'
}

export function useMoments(uid: string | null, useCloudSync = false) {
  const [data, setData] = useState<WorkspaceData>(() =>
    uid ? loadWorkspace(uid) : { folders: [], moments: [] },
  )
  const [loadedUid, setLoadedUid] = useState<string | null>(uid)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    useCloudSync && uid && uid !== GUEST_UID && db ? 'syncing' : 'local',
  )
  const [syncError, setSyncError] = useState<string | null>(null)
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)

  const cloudActive = Boolean(useCloudSync && uid && uid !== GUEST_UID && db)

  // Always keep a synchronous ref to the latest workspace data (avoids React 19 deferred updater bugs)
  const dataRef = useRef<WorkspaceData>(data)
  dataRef.current = data

  // Snapshot of pre-cloud localStorage data taken BEFORE onSnapshot can overwrite it
  const initialLocalRef = useRef<WorkspaceData>({ folders: [], moments: [] })
  const migratedRef = useRef<string | null>(null)
  const momentsReadyRef = useRef(false)
  const foldersReadyRef = useRef(false)
  const serverSyncedRef = useRef(false)

  // Initial local load on user change
  useEffect(() => {
    if (!uid) {
      const empty = { folders: [], moments: [] }
      dataRef.current = empty
      initialLocalRef.current = empty
      setData(empty)
      setLoadedUid(null)
      setSyncStatus('local')
      setSyncError(null)
      return
    }
    const local = loadWorkspace(uid)
    dataRef.current = local
    initialLocalRef.current = local
    setData(local)
    setLoadedUid(uid)
    setSyncError(null)
    migratedRef.current = null
    momentsReadyRef.current = false
    foldersReadyRef.current = false
    serverSyncedRef.current = false
    if (!cloudActive) {
      setSyncStatus('local')
    }
  }, [uid, cloudActive])

  // Persist local cache whenever data changes (only after initial cloud snapshot arrives when cloud sync is active)
  useEffect(() => {
    if (!uid || loadedUid !== uid) return
    if (cloudActive && !serverSyncedRef.current) return
    try {
      localStorage.setItem(getStorageKey(uid), JSON.stringify(data))
    } catch {
      // ignore quota errors
    }
  }, [data, uid, loadedUid, cloudActive])

  // Cross-tab live sync for local / Guest workspaces via storage events
  useEffect(() => {
    if (!uid) return
    const key = getStorageKey(uid)
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key || !e.newValue) return
      try {
        const parsed = JSON.parse(e.newValue) as Partial<WorkspaceData>
        if (Array.isArray(parsed.folders) && Array.isArray(parsed.moments)) {
          const next = { folders: parsed.folders, moments: parsed.moments }
          dataRef.current = next
          setData(next)
        }
      } catch {
        // ignore invalid payload
      }
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [uid])

  // Real-time Firestore live listeners (syncs across phones, tablets, laptops & tabs instantly)
  useEffect(() => {
    if (!cloudActive || !uid || !db) return
    const firestore = db
    setSyncStatus('syncing')
    setSyncError(null)

    const momentsCol = collection(firestore, 'users', uid, 'moments')
    const foldersCol = collection(firestore, 'users', uid, 'folders')

    let latestMomentsFromServer = false
    let latestFoldersFromServer = false
    let latestMomentsCount = 0
    let latestFoldersCount = 0

    const maybeMigrateLocalToCloud = async () => {
      if (migratedRef.current === uid) return
      if (!latestMomentsFromServer || !latestFoldersFromServer) return
      migratedRef.current = uid

      // One-time seamless migration if cloud is empty and this browser had pre-existing local data
      if (latestMomentsCount === 0 && latestFoldersCount === 0) {
        const local = initialLocalRef.current
        if (local.moments.length > 0 || local.folders.length > 0) {
          try {
            const batch = writeBatch(firestore)
            for (const f of local.folders) {
              batch.set(doc(firestore, 'users', uid, 'folders', f.id), sanitizeFolderForCloud(f))
            }
            for (const m of local.moments) {
              batch.set(doc(firestore, 'users', uid, 'moments', m.id), sanitizeMomentForCloud(m))
            }
            await batch.commit()
          } catch (err) {
            setSyncStatus('error')
            setSyncError(formatSyncError(err))
          }
        }
      }
    }

    const markStatus = (fromCache: boolean) => {
      if (momentsReadyRef.current && foldersReadyRef.current) {
        if (!fromCache) {
          serverSyncedRef.current = true
          setSyncStatus('live')
          setSyncError(null)
          setLastSyncedAt(Date.now())
        } else {
          setSyncStatus(navigator.onLine ? 'syncing' : 'offline')
        }
      }
    }

    const unsubMoments = onSnapshot(
      momentsCol,
      { includeMetadataChanges: true },
      (snap) => {
        const nextMoments = snap.docs
          .map((d) => d.data() as MomentItem)
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
        latestMomentsCount = nextMoments.length
        momentsReadyRef.current = true
        if (!snap.metadata.fromCache) {
          latestMomentsFromServer = true
        }
        setData((prev) => {
          const next = { ...prev, moments: nextMoments }
          dataRef.current = next
          return next
        })
        markStatus(snap.metadata.fromCache)
        if (latestMomentsFromServer && latestFoldersFromServer) {
          void maybeMigrateLocalToCloud()
        }
      },
      (err) => {
        setSyncStatus('error')
        setSyncError(formatSyncError(err))
      },
    )

    const unsubFolders = onSnapshot(
      foldersCol,
      { includeMetadataChanges: true },
      (snap) => {
        const nextFolders = snap.docs
          .map((d) => d.data() as Folder)
          .sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0))
        latestFoldersCount = nextFolders.length
        foldersReadyRef.current = true
        if (!snap.metadata.fromCache) {
          latestFoldersFromServer = true
        }
        setData((prev) => {
          const next = { ...prev, folders: nextFolders }
          dataRef.current = next
          return next
        })
        markStatus(snap.metadata.fromCache)
        if (latestMomentsFromServer && latestFoldersFromServer) {
          void maybeMigrateLocalToCloud()
        }
      },
      (err) => {
        setSyncStatus('error')
        setSyncError(formatSyncError(err))
      },
    )

    const onOnline = () => {
      if (serverSyncedRef.current) {
        setSyncStatus('live')
        setSyncError(null)
      }
    }
    const onOffline = () => setSyncStatus('offline')
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    return () => {
      unsubMoments()
      unsubFolders()
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [cloudActive, uid])

  // Auto-backfill any local photos (previously uploaded on this device) up to Firestore cloud media
  const backfilledMediaRef = useRef<Set<string>>(new Set())
  useEffect(() => {
    if (!cloudActive || !uid) return
    for (const m of data.moments) {
      for (const item of m.media) {
        if (!item.storageKey || item.localOnly) continue
        if (backfilledMediaRef.current.has(item.storageKey)) continue
        backfilledMediaRef.current.add(item.storageKey)
        void ensureMediaInCloud(uid, item.storageKey, {
          id: item.storageKey,
          kind: item.kind,
          name: item.name,
          mimeType: item.mimeType,
          size: item.size,
          createdAt: item.createdAt,
        })
      }
    }
  }, [cloudActive, uid, data.moments])

  const upsertMomentCloud = useCallback(
    (moment: MomentItem) => {
      if (!cloudActive || !uid || !db) return
      void setDoc(doc(db, 'users', uid, 'moments', moment.id), sanitizeMomentForCloud(moment)).catch(
        (err) => {
          setSyncStatus('error')
          setSyncError(formatSyncError(err))
        },
      )
    },
    [cloudActive, uid],
  )

  const upsertFolderCloud = useCallback(
    (folder: Folder) => {
      if (!cloudActive || !uid || !db) return
      void setDoc(doc(db, 'users', uid, 'folders', folder.id), sanitizeFolderForCloud(folder)).catch(
        (err) => {
          setSyncStatus('error')
          setSyncError(formatSyncError(err))
        },
      )
    },
    [cloudActive, uid],
  )

  const addMoment = useCallback(
    (moment: Omit<MomentItem, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = Date.now()
      const created: MomentItem = sanitizeMomentForCloud({
        ...moment,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
      })
      const next: WorkspaceData = {
        ...dataRef.current,
        moments: [created, ...dataRef.current.moments],
      }
      dataRef.current = next
      setData(next)
      upsertMomentCloud(created)
      return created
    },
    [upsertMomentCloud],
  )

  const updateMoment = useCallback(
    (id: string, patch: Partial<Omit<MomentItem, 'id' | 'createdAt'>>) => {
      const current = dataRef.current.moments.find((m) => m.id === id)
      if (!current) return
      const updated = sanitizeMomentForCloud({
        ...current,
        ...patch,
        updatedAt: Date.now(),
      })
      const next: WorkspaceData = {
        ...dataRef.current,
        moments: dataRef.current.moments.map((m) => (m.id === id ? updated : m)),
      }
      dataRef.current = next
      setData(next)
      upsertMomentCloud(updated)
    },
    [upsertMomentCloud],
  )

  const deleteMoment = useCallback(
    (id: string) => {
      const target = dataRef.current.moments.find((m) => m.id === id)
      if (target) {
        target.media.forEach((item) => {
          if (item.storageKey) {
            void deleteMediaBlob(item.storageKey)
            if (cloudActive && uid) void deleteMediaFromCloud(uid, item.storageKey)
          }
        })
      }
      const next: WorkspaceData = {
        ...dataRef.current,
        moments: dataRef.current.moments.filter((m) => m.id !== id),
      }
      dataRef.current = next
      setData(next)
      if (cloudActive && uid && db) {
        void deleteDoc(doc(db, 'users', uid, 'moments', id)).catch((err) => {
          setSyncStatus('error')
          setSyncError(formatSyncError(err))
        })
      }
    },
    [cloudActive, uid],
  )

  const togglePin = useCallback(
    (id: string) => {
      const current = dataRef.current.moments.find((m) => m.id === id)
      if (!current) return
      const updated = sanitizeMomentForCloud({
        ...current,
        pinned: !current.pinned,
        updatedAt: Date.now(),
      })
      const next: WorkspaceData = {
        ...dataRef.current,
        moments: dataRef.current.moments.map((m) => (m.id === id ? updated : m)),
      }
      dataRef.current = next
      setData(next)
      upsertMomentCloud(updated)
    },
    [upsertMomentCloud],
  )

  const duplicateMoment = useCallback(
    (id: string) => {
      const src = dataRef.current.moments.find((m) => m.id === id)
      if (!src) return
      const now = Date.now()
      const copy = sanitizeMomentForCloud({
        ...src,
        id: crypto.randomUUID(),
        title: `${src.title} (Copy)`.slice(0, 200),
        pinned: false,
        createdAt: now,
        updatedAt: now,
      })
      const next: WorkspaceData = {
        ...dataRef.current,
        moments: [copy, ...dataRef.current.moments],
      }
      dataRef.current = next
      setData(next)
      upsertMomentCloud(copy)
    },
    [upsertMomentCloud],
  )

  const moveMomentToFolder = useCallback(
    (id: string, folderId: string | null) => {
      const current = dataRef.current.moments.find((m) => m.id === id)
      if (!current) return
      const updated = sanitizeMomentForCloud({
        ...current,
        folderId,
        updatedAt: Date.now(),
      })
      const next: WorkspaceData = {
        ...dataRef.current,
        moments: dataRef.current.moments.map((m) => (m.id === id ? updated : m)),
      }
      dataRef.current = next
      setData(next)
      upsertMomentCloud(updated)
    },
    [upsertMomentCloud],
  )

  const addFolder = useCallback(
    (folder: Omit<Folder, 'id' | 'createdAt'>) => {
      const created = sanitizeFolderForCloud({
        ...folder,
        id: `folder-${crypto.randomUUID().slice(0, 8)}`,
        createdAt: Date.now(),
      })
      const next: WorkspaceData = {
        ...dataRef.current,
        folders: [...dataRef.current.folders, created],
      }
      dataRef.current = next
      setData(next)
      upsertFolderCloud(created)
      return created
    },
    [upsertFolderCloud],
  )

  const updateFolder = useCallback(
    (id: string, patch: Partial<Omit<Folder, 'id' | 'createdAt'>>) => {
      const current = dataRef.current.folders.find((f) => f.id === id)
      if (!current) return
      const updated = sanitizeFolderForCloud({ ...current, ...patch })
      const next: WorkspaceData = {
        ...dataRef.current,
        folders: dataRef.current.folders.map((f) => (f.id === id ? updated : f)),
      }
      dataRef.current = next
      setData(next)
      upsertFolderCloud(updated)
    },
    [upsertFolderCloud],
  )

  const deleteFolder = useCallback(
    (id: string) => {
      const affectedMoments: MomentItem[] = []
      const next: WorkspaceData = {
        folders: dataRef.current.folders.filter((f) => f.id !== id),
        moments: dataRef.current.moments.map((m) => {
          if (m.folderId !== id) return m
          const updated = sanitizeMomentForCloud({ ...m, folderId: null, updatedAt: Date.now() })
          affectedMoments.push(updated)
          return updated
        }),
      }
      dataRef.current = next
      setData(next)
      if (cloudActive && uid && db) {
        const batch = writeBatch(db)
        batch.delete(doc(db, 'users', uid, 'folders', id))
        for (const m of affectedMoments) {
          batch.set(doc(db, 'users', uid, 'moments', m.id), m)
        }
        void batch.commit().catch((err) => {
          setSyncStatus('error')
          setSyncError(formatSyncError(err))
        })
      }
    },
    [cloudActive, uid],
  )

  const exportJson = useCallback(() => {
    return JSON.stringify(
      { version: 1, exportedAt: new Date().toISOString(), ...dataRef.current },
      null,
      2,
    )
  }, [])

  const importJson = useCallback(
    (raw: string) => {
      if (raw.length > MAX_JSON_IMPORT_BYTES) {
        throw new Error('Backup file is too large (max 5 MB).')
      }
      const parsed = JSON.parse(raw) as Partial<WorkspaceData>
      if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.folders) || !Array.isArray(parsed.moments)) {
        throw new Error('Invalid backup file format.')
      }
      const nextFolders = parsed.folders.slice(0, 200).map(sanitizeFolderForCloud)
      const nextMoments = parsed.moments.slice(0, 1000).map(sanitizeMomentForCloud)
      const next = { folders: nextFolders, moments: nextMoments }
      dataRef.current = next
      setData(next)
      if (cloudActive && uid && db) {
        const batch = writeBatch(db)
        for (const f of nextFolders) {
          batch.set(doc(db, 'users', uid, 'folders', f.id), f)
        }
        for (const m of nextMoments) {
          batch.set(doc(db, 'users', uid, 'moments', m.id), m)
        }
        void batch.commit().catch((err) => {
          setSyncStatus('error')
          setSyncError(formatSyncError(err))
        })
      }
    },
    [cloudActive, uid],
  )

  const resetToSamples = useCallback(() => {
    const prevSnapshot = dataRef.current
    const next = {
      folders: createSeedFolders(),
      moments: createSeedMoments(),
    }
    dataRef.current = next
    setData(next)
    if (cloudActive && uid && db) {
      const batch = writeBatch(db)
      for (const f of prevSnapshot.folders) {
        batch.delete(doc(db, 'users', uid, 'folders', f.id))
      }
      for (const m of prevSnapshot.moments) {
        batch.delete(doc(db, 'users', uid, 'moments', m.id))
      }
      void batch.commit().catch((err) => {
        setSyncStatus('error')
        setSyncError(formatSyncError(err))
      })
    }
  }, [cloudActive, uid])

  const forceSyncNow = useCallback(async (): Promise<string> => {
    if (!cloudActive || !uid || !db) {
      return 'Sign in with Google or Email to sync across devices.'
    }
    setSyncStatus('syncing')
    setSyncError(null)
    try {
      const momentsCol = collection(db, 'users', uid, 'moments')
      const foldersCol = collection(db, 'users', uid, 'folders')
      const [mSnap, fSnap] = await Promise.all([
        getDocsFromServer(momentsCol),
        getDocsFromServer(foldersCol),
      ])

      const serverMoments = new Map<string, MomentItem>()
      mSnap.forEach((d) => {
        const item = d.data() as MomentItem
        serverMoments.set(d.id, item)
      })
      const serverFolders = new Map<string, Folder>()
      fSnap.forEach((d) => {
        const item = d.data() as Folder
        serverFolders.set(d.id, item)
      })

      // Merge local items missing or newer on server, push them up
      const batch = writeBatch(db)
      let pushed = 0
      for (const f of dataRef.current.folders) {
        if (!serverFolders.has(f.id)) {
          const clean = sanitizeFolderForCloud(f)
          batch.set(doc(db, 'users', uid, 'folders', clean.id), clean)
          serverFolders.set(clean.id, clean)
          pushed += 1
        }
      }
      for (const m of dataRef.current.moments) {
        const existing = serverMoments.get(m.id)
        if (!existing || (m.updatedAt ?? 0) > (existing.updatedAt ?? 0)) {
          const clean = sanitizeMomentForCloud(m)
          batch.set(doc(db, 'users', uid, 'moments', clean.id), clean)
          serverMoments.set(clean.id, clean)
          pushed += 1
        }
      }
      if (pushed > 0) {
        await batch.commit()
      }

      const merged = {
        folders: Array.from(serverFolders.values()).sort((a, b) => (a.createdAt ?? 0) - (b.createdAt ?? 0)),
        moments: Array.from(serverMoments.values()).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0)),
      }
      dataRef.current = merged
      setData(merged)
      serverSyncedRef.current = true
      setSyncStatus('live')
      setLastSyncedAt(Date.now())
      return `Synced! ${merged.moments.length} moments, ${merged.folders.length} folders${pushed > 0 ? ` (${pushed} uploaded)` : ''}.`
    } catch (err) {
      const msg = formatSyncError(err)
      setSyncStatus('error')
      setSyncError(msg)
      throw new Error(msg)
    }
  }, [cloudActive, uid])

  return {
    folders: data.folders,
    moments: data.moments,
    syncStatus,
    syncError,
    lastSyncedAt,
    forceSyncNow,
    dismissSyncError: () => setSyncError(null),
    addMoment,
    updateMoment,
    deleteMoment,
    togglePin,
    duplicateMoment,
    moveMomentToFolder,
    addFolder,
    updateFolder,
    deleteFolder,
    exportJson,
    importJson,
    resetToSamples,
  }
}
