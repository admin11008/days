import { useCallback, useEffect, useState } from 'react'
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

interface WorkspaceData {
  folders: Folder[]
  moments: MomentItem[]
}

function getStorageKey(uid: string) {
  return `days_workspace_v1_${uid}`
}

const GUEST_UID = 'guest_workspace'

function loadWorkspace(uid: string): WorkspaceData {
  const isGuest = uid === GUEST_UID
  try {
    const raw = localStorage.getItem(getStorageKey(uid))
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WorkspaceData>
      if (Array.isArray(parsed.folders) && Array.isArray(parsed.moments)) {
        if (isGuest) {
          // Always show example data if Guest workspace is empty (e.g. cleared earlier)
          if (parsed.moments.length > 0 || parsed.folders.length > 0) {
            return { folders: parsed.folders, moments: parsed.moments }
          }
          return {
            folders: createGuestSeedFolders(),
            moments: createGuestSeedMoments(),
          }
        }
        // Real user accounts: strip old built-in example data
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

export function useMoments(uid: string | null) {
  const [data, setData] = useState<WorkspaceData>(() =>
    uid ? loadWorkspace(uid) : { folders: [], moments: [] },
  )
  const [loadedUid, setLoadedUid] = useState<string | null>(uid)

  useEffect(() => {
    if (!uid) {
      setData({ folders: [], moments: [] })
      setLoadedUid(null)
      return
    }
    setData(loadWorkspace(uid))
    setLoadedUid(uid)
  }, [uid])

  useEffect(() => {
    if (!uid || loadedUid !== uid) return
    try {
      localStorage.setItem(getStorageKey(uid), JSON.stringify(data))
    } catch {
      // ignore quota errors
    }
  }, [data, uid, loadedUid])

  const addMoment = useCallback((moment: Omit<MomentItem, 'id' | 'createdAt' | 'updatedAt'>) => {
    const now = Date.now()
    const created: MomentItem = {
      ...moment,
      id: crypto.randomUUID(),
      createdAt: now,
      updatedAt: now,
    }
    setData((prev) => ({ ...prev, moments: [created, ...prev.moments] }))
    return created
  }, [])

  const updateMoment = useCallback((id: string, patch: Partial<Omit<MomentItem, 'id' | 'createdAt'>>) => {
    setData((prev) => ({
      ...prev,
      moments: prev.moments.map((m) =>
        m.id === id ? { ...m, ...patch, updatedAt: Date.now() } : m,
      ),
    }))
  }, [])

  const deleteMoment = useCallback((id: string) => {
    setData((prev) => {
      const target = prev.moments.find((m) => m.id === id)
      if (target) {
        target.media.forEach((item) => {
          if (item.storageKey) void deleteMediaBlob(item.storageKey)
        })
      }
      return { ...prev, moments: prev.moments.filter((m) => m.id !== id) }
    })
  }, [])

  const togglePin = useCallback((id: string) => {
    setData((prev) => ({
      ...prev,
      moments: prev.moments.map((m) =>
        m.id === id ? { ...m, pinned: !m.pinned, updatedAt: Date.now() } : m,
      ),
    }))
  }, [])

  const duplicateMoment = useCallback((id: string) => {
    setData((prev) => {
      const src = prev.moments.find((m) => m.id === id)
      if (!src) return prev
      const now = Date.now()
      const copy: MomentItem = {
        ...src,
        id: crypto.randomUUID(),
        title: `${src.title} (Copy)`,
        pinned: false,
        createdAt: now,
        updatedAt: now,
      }
      return { ...prev, moments: [copy, ...prev.moments] }
    })
  }, [])

  const moveMomentToFolder = useCallback((id: string, folderId: string | null) => {
    setData((prev) => ({
      ...prev,
      moments: prev.moments.map((m) =>
        m.id === id ? { ...m, folderId, updatedAt: Date.now() } : m,
      ),
    }))
  }, [])

  const addFolder = useCallback((folder: Omit<Folder, 'id' | 'createdAt'>) => {
    const created: Folder = {
      ...folder,
      id: `folder-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: Date.now(),
    }
    setData((prev) => ({ ...prev, folders: [...prev.folders, created] }))
    return created
  }, [])

  const updateFolder = useCallback((id: string, patch: Partial<Omit<Folder, 'id' | 'createdAt'>>) => {
    setData((prev) => ({
      ...prev,
      folders: prev.folders.map((f) => (f.id === id ? { ...f, ...patch } : f)),
    }))
  }, [])

  const deleteFolder = useCallback((id: string) => {
    setData((prev) => ({
      folders: prev.folders.filter((f) => f.id !== id),
      moments: prev.moments.map((m) => (m.folderId === id ? { ...m, folderId: null } : m)),
    }))
  }, [])

  const exportJson = useCallback(() => {
    return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), ...data }, null, 2)
  }, [data])

  const importJson = useCallback((raw: string) => {
    const parsed = JSON.parse(raw) as Partial<WorkspaceData>
    if (!Array.isArray(parsed.folders) || !Array.isArray(parsed.moments)) {
      throw new Error('Invalid backup file format.')
    }
    setData({ folders: parsed.folders, moments: parsed.moments })
  }, [])

  const resetToSamples = useCallback(() => {
    setData({
      folders: createSeedFolders(),
      moments: createSeedMoments(),
    })
  }, [])

  return {
    folders: data.folders,
    moments: data.moments,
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
