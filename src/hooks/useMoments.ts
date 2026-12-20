import { useCallback, useEffect, useRef, useState } from 'react'
import {
  collection,
  deleteDoc,
  doc,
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
import { deleteMediaBlob } from '../lib/mediaDb'
import { db } from '../lib/firebase'

interface WorkspaceData {
  folders: Folder[]
  moments: MomentItem[]
}

export type SyncStatus = 'local' | 'syncing' | 'live' | 'offline'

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

/** Firestore rejects `undefined` property values, so strip them recursively */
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

export function useMoments(uid: string | null, useCloudSync = false) {
  const [data, setData] = useState<WorkspaceData>(() =>
    uid ? loadWorkspace(uid) : { folders: [], moments: [] },
  )
  const [loadedUid, setLoadedUid] = useState<string | null>(uid)
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    useCloudSync && uid && uid !== GUEST_UID && db ? 'syncing' : 'local',
  )

  const cloudActive = Boolean(useCloudSync && uid && uid !== GUEST_UID && db)
  const migratedRef = useRef<string | null>(null)
  const momentsReadyRef = useRef(false)
  const foldersReadyRef = useRef(false)

  // Initial local load on user change
  useEffect(() => {
    if (!uid) {
      setData({ folders: [], moments: [] })
      setLoadedUid(null)
      setSyncStatus('local')
      return
    }
    setData(loadWorkspace(uid))
    setLoadedUid(uid)
    migratedRef.current = null
    momentsReadyRef.current = false
    foldersReadyRef.current = false
    if (!cloudActive) {
      setSyncStatus('local')
    }
  }, [uid, cloudActive])

  // Persist local cache whenever data changes
  useEffect(() => {
    if (!uid || loadedUid !== uid) return
    try {
      localStorage.setItem(getStorageKey(uid), JSON.stringify(data))
    } catch {
      // ignore quota errors
    }
  }, [data, uid, loadedUid])

  // Cross-tab live sync for local / Guest workspaces via storage events
  useEffect(() => {
    if (!uid) return
    const key = getStorageKey(uid)
    const onStorage = (e: StorageEvent) => {
      if (e.key !== key || !e.newValue) return
      try {
        const parsed = JSON.parse(e.newValue) as Partial<WorkspaceData>
        if (Array.isArray(parsed.folders) && Array.isArray(parsed.moments)) {
          setData({ folders: parsed.folders, moments: parsed.moments })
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

    const momentsCol = collection(firestore, 'users', uid, 'moments')
    const foldersCol = collection(firestore, 'users', uid, 'folders')

    const maybeMigrateLocalToCloud = async (cloudMomentsCount: number, cloudFoldersCount: number) => {
      if (migratedRef.current === uid) return
      if (!momentsReadyRef.current || !foldersReadyRef.current) return
      migratedRef.current = uid

      // One-time seamless migration if cloud is brand new and this browser already has moments/folders
      if (cloudMomentsCount === 0 && cloudFoldersCount === 0) {
        const local = loadWorkspace(uid)
        if (local.moments.length > 0 || local.folders.length > 0) {
          try {
            const batch = writeBatch(firestore)
            for (const f of local.folders) {
              batch.set(doc(firestore, 'users', uid, 'folders', f.id), stripUndefined(f))
            }
            for (const m of local.moments) {
              batch.set(doc(firestore, 'users', uid, 'moments', m.id), stripUndefined(m))
            }
            await batch.commit()
          } catch {
            // keep local safely if offline or rules not ready yet
          }
        }
      }
    }

    const markStatus = (fromCache: boolean) => {
      if (momentsReadyRef.current && foldersReadyRef.current) {
        setSyncStatus(fromCache && !navigator.onLine ? 'offline' : 'live')
      }
    }

    let latestMomentsCount = 0
    let latestFoldersCount = 0

    const unsubMoments = onSnapshot(
      momentsCol,
      { includeMetadataChanges: true },
      (snap) => {
        const nextMoments = snap.docs
          .map((d) => d.data() as MomentItem)
          .sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0))
        latestMomentsCount = nextMoments.length
        momentsReadyRef.current = true
        setData((prev) => ({ ...prev, moments: nextMoments }))
        markStatus(snap.metadata.fromCache)
        if (!snap.metadata.fromCache) {
          void maybeMigrateLocalToCloud(latestMomentsCount, latestFoldersCount)
        }
      },
      () => {
        setSyncStatus('offline')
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
        setData((prev) => ({ ...prev, folders: nextFolders }))
        markStatus(snap.metadata.fromCache)
        if (!snap.metadata.fromCache) {
          void maybeMigrateLocalToCloud(latestMomentsCount, latestFoldersCount)
        }
      },
      () => {
        setSyncStatus('offline')
      },
    )

    const onOnline = () => setSyncStatus('live')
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

  const upsertMomentCloud = useCallback(
    (moment: MomentItem) => {
      if (!cloudActive || !uid || !db) return
      void setDoc(doc(db, 'users', uid, 'moments', moment.id), stripUndefined(moment)).catch(() => {
        setSyncStatus('offline')
      })
    },
    [cloudActive, uid],
  )

  const upsertFolderCloud = useCallback(
    (folder: Folder) => {
      if (!cloudActive || !uid || !db) return
      void setDoc(doc(db, 'users', uid, 'folders', folder.id), stripUndefined(folder)).catch(() => {
        setSyncStatus('offline')
      })
    },
    [cloudActive, uid],
  )

  const addMoment = useCallback(
    (moment: Omit<MomentItem, 'id' | 'createdAt' | 'updatedAt'>) => {
      const now = Date.now()
      const created: MomentItem = {
        ...moment,
        id: crypto.randomUUID(),
        createdAt: now,
        updatedAt: now,
      }
      setData((prev) => ({ ...prev, moments: [created, ...prev.moments] }))
      upsertMomentCloud(created)
      return created
    },
    [upsertMomentCloud],
  )

  const updateMoment = useCallback(
    (id: string, patch: Partial<Omit<MomentItem, 'id' | 'createdAt'>>) => {
      const now = Date.now()
      let updated: MomentItem | null = null
      setData((prev) => ({
        ...prev,
        moments: prev.moments.map((m) => {
          if (m.id !== id) return m
          updated = { ...m, ...patch, updatedAt: now }
          return updated
        }),
      }))
      if (updated) upsertMomentCloud(updated)
    },
    [upsertMomentCloud],
  )

  const deleteMoment = useCallback(
    (id: string) => {
      setData((prev) => {
        const target = prev.moments.find((m) => m.id === id)
        if (target) {
          target.media.forEach((item) => {
            if (item.storageKey) void deleteMediaBlob(item.storageKey)
          })
        }
        return { ...prev, moments: prev.moments.filter((m) => m.id !== id) }
      })
      if (cloudActive && uid && db) {
        void deleteDoc(doc(db, 'users', uid, 'moments', id)).catch(() => setSyncStatus('offline'))
      }
    },
    [cloudActive, uid],
  )

  const togglePin = useCallback(
    (id: string) => {
      let updated: MomentItem | null = null
      setData((prev) => ({
        ...prev,
        moments: prev.moments.map((m) => {
          if (m.id !== id) return m
          updated = { ...m, pinned: !m.pinned, updatedAt: Date.now() }
          return updated
        }),
      }))
      if (updated) upsertMomentCloud(updated)
    },
    [upsertMomentCloud],
  )

  const duplicateMoment = useCallback(
    (id: string) => {
      let copy: MomentItem | null = null
      setData((prev) => {
        const src = prev.moments.find((m) => m.id === id)
        if (!src) return prev
        const now = Date.now()
        copy = {
          ...src,
          id: crypto.randomUUID(),
          title: `${src.title} (Copy)`,
          pinned: false,
          createdAt: now,
          updatedAt: now,
        }
        return { ...prev, moments: [copy, ...prev.moments] }
      })
      if (copy) upsertMomentCloud(copy)
    },
    [upsertMomentCloud],
  )

  const moveMomentToFolder = useCallback(
    (id: string, folderId: string | null) => {
      let updated: MomentItem | null = null
      setData((prev) => ({
        ...prev,
        moments: prev.moments.map((m) => {
          if (m.id !== id) return m
          updated = { ...m, folderId, updatedAt: Date.now() }
          return updated
        }),
      }))
      if (updated) upsertMomentCloud(updated)
    },
    [upsertMomentCloud],
  )

  const addFolder = useCallback(
    (folder: Omit<Folder, 'id' | 'createdAt'>) => {
      const created: Folder = {
        ...folder,
        id: `folder-${crypto.randomUUID().slice(0, 8)}`,
        createdAt: Date.now(),
      }
      setData((prev) => ({ ...prev, folders: [...prev.folders, created] }))
      upsertFolderCloud(created)
      return created
    },
    [upsertFolderCloud],
  )

  const updateFolder = useCallback(
    (id: string, patch: Partial<Omit<Folder, 'id' | 'createdAt'>>) => {
      let updated: Folder | null = null
      setData((prev) => ({
        ...prev,
        folders: prev.folders.map((f) => {
          if (f.id !== id) return f
          updated = { ...f, ...patch }
          return updated
        }),
      }))
      if (updated) upsertFolderCloud(updated)
    },
    [upsertFolderCloud],
  )

  const deleteFolder = useCallback(
    (id: string) => {
      const affectedMoments: MomentItem[] = []
      setData((prev) => ({
        folders: prev.folders.filter((f) => f.id !== id),
        moments: prev.moments.map((m) => {
          if (m.folderId !== id) return m
          const next = { ...m, folderId: null, updatedAt: Date.now() }
          affectedMoments.push(next)
          return next
        }),
      }))
      if (cloudActive && uid && db) {
        const batch = writeBatch(db)
        batch.delete(doc(db, 'users', uid, 'folders', id))
        for (const m of affectedMoments) {
          batch.set(doc(db, 'users', uid, 'moments', m.id), stripUndefined(m))
        }
        void batch.commit().catch(() => setSyncStatus('offline'))
      }
    },
    [cloudActive, uid],
  )

  const exportJson = useCallback(() => {
    return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2)
  }, [data])

  const importJson = useCallback(
    (raw: string) => {
      const parsed = JSON.parse(raw) as Partial<WorkspaceData>
      if (!Array.isArray(parsed.folders) || !Array.isArray(parsed.moments)) {
        throw new Error('Invalid backup file format.')
      }
      setData({ folders: parsed.folders, moments: parsed.moments })
      if (cloudActive && uid && db) {
        const batch = writeBatch(db)
        for (const f of parsed.folders) {
          batch.set(doc(db, 'users', uid, 'folders', f.id), stripUndefined(f))
        }
        for (const m of parsed.moments) {
          batch.set(doc(db, 'users', uid, 'moments', m.id), stripUndefined(m))
        }
        void batch.commit().catch(() => setSyncStatus('offline'))
      }
    },
    [cloudActive, uid],
  )

  const resetToSamples = useCallback(() => {
    const prevSnapshot = data
    setData({
      folders: createSeedFolders(),
      moments: createSeedMoments(),
    })
    if (cloudActive && uid && db) {
      const batch = writeBatch(db)
      for (const f of prevSnapshot.folders) {
        batch.delete(doc(db, 'users', uid, 'folders', f.id))
      }
      for (const m of prevSnapshot.moments) {
        batch.delete(doc(db, 'users', uid, 'moments', m.id))
      }
      void batch.commit().catch(() => setSyncStatus('offline'))
    }
  }, [cloudActive, uid, data])

  return {
    folders: data.folders,
    moments: data.moments,
    syncStatus,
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
