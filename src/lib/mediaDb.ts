import { deleteDoc, doc, getDoc, onSnapshot, setDoc } from 'firebase/firestore'
import { db } from './firebase'
import {
  isSafeRasterOrVideoDataUrl,
  SAFE_IMAGE_MIME_TYPES,
  SAFE_VIDEO_MIME_TYPES,
  sanitizeFilename,
} from './security'
import type { MediaKind } from '../types'

const DB_NAME = 'days_media_store_v1'
const STORE_NAME = 'blobs'
const DB_VERSION = 1

/** Max base64 data URL length safely under Firestore's 1 MiB document limit */
export const MAX_CLOUD_DATA_URL_LEN = 880_000
export const MAX_CLOUD_VIDEO_BYTES = 620_000

let dbPromise: Promise<IDBDatabase> | null = null
const urlCache = new Map<string, string>()

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION)
    req.onupgradeneeded = () => {
      const idb = req.result
      if (!idb.objectStoreNames.contains(STORE_NAME)) {
        idb.createObjectStore(STORE_NAME)
      }
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  return dbPromise
}

export async function saveMediaBlob(key: string, blob: Blob): Promise<void> {
  const idb = await openDb()
  await new Promise<void>((resolve, reject) => {
    const tx = idb.transaction(STORE_NAME, 'readwrite')
    tx.objectStore(STORE_NAME).put(blob, key)
    tx.oncomplete = () => resolve()
    tx.onerror = () => reject(tx.error)
  })
  const existing = urlCache.get(key)
  if (existing) {
    URL.revokeObjectURL(existing)
    urlCache.delete(key)
  }
}

export async function getMediaBlob(key: string): Promise<Blob | null> {
  try {
    const idb = await openDb()
    const blob = await new Promise<Blob | undefined>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(key)
      req.onsuccess = () => resolve(req.result as Blob | undefined)
      req.onerror = () => reject(req.error)
    })
    return blob ?? null
  } catch {
    return null
  }
}

export async function getMediaBlobUrl(key: string): Promise<string | null> {
  const cached = urlCache.get(key)
  if (cached) return cached
  const blob = await getMediaBlob(key)
  if (!blob) return null
  const url = URL.createObjectURL(blob)
  urlCache.set(key, url)
  return url
}

export async function deleteMediaBlob(key: string): Promise<void> {
  try {
    const existing = urlCache.get(key)
    if (existing) {
      URL.revokeObjectURL(existing)
      urlCache.delete(key)
    }
    const idb = await openDb()
    await new Promise<void>((resolve, reject) => {
      const tx = idb.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).delete(key)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
    })
  } catch {
    // ignore cleanup failures
  }
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export function fileToDataUrl(file: File): Promise<string> {
  return blobToDataUrl(file)
}

/** Resize & compress an image blob so it fits safely inside Firestore (free cloud sync) */
export async function compressImageForCloud(blob: Blob): Promise<{ dataUrl: string; mimeType: string; size: number } | null> {
  // Keep small GIFs as-is to preserve animation if they already fit
  if (blob.type === 'image/gif' && blob.size <= MAX_CLOUD_VIDEO_BYTES) {
    const rawUrl = await blobToDataUrl(blob)
    if (rawUrl.length <= MAX_CLOUD_DATA_URL_LEN) {
      return { dataUrl: rawUrl, mimeType: blob.type, size: blob.size }
    }
  }

  // If already small enough, return directly
  if (blob.size <= 350_000) {
    const rawUrl = await blobToDataUrl(blob)
    if (rawUrl.length <= MAX_CLOUD_DATA_URL_LEN) {
      return { dataUrl: rawUrl, mimeType: blob.type || 'image/jpeg', size: blob.size }
    }
  }

  try {
    const imgUrl = URL.createObjectURL(blob)
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image()
      el.onload = () => resolve(el)
      el.onerror = (e) => reject(e)
      el.src = imgUrl
    })
    URL.revokeObjectURL(imgUrl)

    const attempts: Array<{ maxDim: number; quality: number; mime: string }> = [
      { maxDim: 1400, quality: 0.8, mime: 'image/webp' },
      { maxDim: 1200, quality: 0.72, mime: 'image/jpeg' },
      { maxDim: 960, quality: 0.62, mime: 'image/jpeg' },
      { maxDim: 760, quality: 0.52, mime: 'image/jpeg' },
    ]

    for (const att of attempts) {
      const scale = Math.min(1, att.maxDim / Math.max(img.width || 1, img.height || 1))
      const w = Math.max(1, Math.round(img.width * scale))
      const h = Math.max(1, Math.round(img.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      if (!ctx) continue
      ctx.drawImage(img, 0, 0, w, h)
      const dataUrl = canvas.toDataURL(att.mime, att.quality)
      if (dataUrl.length <= MAX_CLOUD_DATA_URL_LEN && /^data:image\//.test(dataUrl)) {
        const approxBytes = Math.round(((dataUrl.length - dataUrl.indexOf(',') - 1) * 3) / 4)
        return { dataUrl, mimeType: dataUrl.slice(5, dataUrl.indexOf(';')) || att.mime, size: approxBytes }
      }
    }
    return null
  } catch {
    return null
  }
}

export interface CloudMediaMeta {
  id: string
  kind: MediaKind
  name: string
  mimeType: string
  size: number
  createdAt: number
}

const uploadedCache = new Set<string>()
const uploadingSet = new Set<string>()

/** Upload a media blob (photo or small video) to Firestore `users/{uid}/media/{key}` */
export async function uploadMediaToCloud(
  uid: string,
  key: string,
  blob: Blob,
  meta: CloudMediaMeta,
): Promise<boolean> {
  if (!db || !uid || uid === 'guest_workspace') return false
  const safeKey = key.slice(0, 128)
  if (uploadedCache.has(safeKey) || uploadingSet.has(safeKey)) return uploadedCache.has(safeKey)

  uploadingSet.add(safeKey)
  try {
    let payloadDataUrl: string | null = null
    let payloadMime = meta.mimeType || blob.type || (meta.kind === 'video' ? 'video/mp4' : 'image/jpeg')
    let payloadSize = blob.size

    if (meta.kind === 'image') {
      const compressed = await compressImageForCloud(blob)
      if (!compressed || !SAFE_IMAGE_MIME_TYPES.has(compressed.mimeType.toLowerCase())) return false
      if (!isSafeRasterOrVideoDataUrl(compressed.dataUrl)) return false
      payloadDataUrl = compressed.dataUrl
      payloadMime = compressed.mimeType.toLowerCase()
      payloadSize = compressed.size
    } else if (meta.kind === 'video') {
      if (blob.size > MAX_CLOUD_VIDEO_BYTES) return false
      const url = await blobToDataUrl(blob)
      if (
        url.length > MAX_CLOUD_DATA_URL_LEN ||
        !SAFE_VIDEO_MIME_TYPES.has(payloadMime.toLowerCase()) ||
        !isSafeRasterOrVideoDataUrl(url)
      ) {
        return false
      }
      payloadDataUrl = url
      payloadMime = payloadMime.toLowerCase()
    }

    if (!payloadDataUrl) return false

    await setDoc(doc(db, 'users', uid, 'media', safeKey), {
      id: safeKey,
      kind: meta.kind,
      mimeType: payloadMime.slice(0, 100),
      name: sanitizeFilename(meta.name || 'media').slice(0, 255),
      size: Math.min(1_048_576, Math.max(0, Math.round(payloadSize))),
      dataUrl: payloadDataUrl,
      createdAt: Number.isFinite(meta.createdAt) ? Math.floor(meta.createdAt) : Date.now(),
    })

    uploadedCache.add(safeKey)
    return true
  } catch (err) {
    if (import.meta.env.DEV) console.error('[Day Media Cloud Upload]', err)
    return false
  } finally {
    uploadingSet.delete(safeKey)
  }
}

/** Ensures a local-only media blob gets uploaded to Firestore if the cloud doc doesn't exist yet */
export async function ensureMediaInCloud(uid: string, key: string, meta: CloudMediaMeta): Promise<void> {
  if (!db || !uid || uid === 'guest_workspace') return
  const safeKey = key.slice(0, 128)
  if (uploadedCache.has(safeKey) || uploadingSet.has(safeKey)) return
  const localBlob = await getMediaBlob(key)
  if (!localBlob) return
  try {
    const existing = await getDoc(doc(db, 'users', uid, 'media', safeKey))
    if (existing.exists()) {
      uploadedCache.add(safeKey)
      return
    }
    await uploadMediaToCloud(uid, safeKey, localBlob, meta)
  } catch {
    // ignore transient offline errors
  }
}

export async function deleteMediaFromCloud(uid: string, key: string): Promise<void> {
  if (!db || !uid || uid === 'guest_workspace') return
  const safeKey = key.slice(0, 128)
  uploadedCache.delete(safeKey)
  try {
    await deleteDoc(doc(db, 'users', uid, 'media', safeKey))
  } catch {
    // ignore cleanup failures
  }
}

/**
 * Subscribe to a cloud media document in real time (so PC automatically displays
 * a photo as soon as the phone uploads it!). Calls `onResolved(dataUrl | null)`.
 */
export function subscribeCloudMedia(
  uid: string,
  key: string,
  onResolved: (dataUrl: string | null) => void,
): () => void {
  if (!db || !uid || uid === 'guest_workspace') {
    onResolved(null)
    return () => undefined
  }
  const safeKey = key.slice(0, 128)
  return onSnapshot(
    doc(db, 'users', uid, 'media', safeKey),
    (snap) => {
      if (!snap.exists()) {
        onResolved(null)
        return
      }
      const data = snap.data() as { dataUrl?: string }
      if (typeof data.dataUrl === 'string' && isSafeRasterOrVideoDataUrl(data.dataUrl)) {
        uploadedCache.add(safeKey)
        onResolved(data.dataUrl)
        // Cache locally in IndexedDB for instant offline loads next time
        void fetch(data.dataUrl)
          .then((r) => r.blob())
          .then((blob) => saveMediaBlob(key, blob))
          .catch(() => undefined)
      } else {
        onResolved(null)
      }
    },
    () => {
      onResolved(null)
    },
  )
}
