/**
 * Centralized frontend security utilities:
 * - Safe URL validation (blocks javascript:, data:, vbscript:, CSS injection chars)
 * - Strict file upload validation (MIME + extension allowlist, blocks executables & SVG)
 * - Filename sanitization (strips path traversal & unsafe chars, generates UUID keys)
 * - Safe CSV formula-injection escaping (defends spreadsheet exports)
 * - Client-side rate limiter / cooldown helper
 */

export const SAFE_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/gif',
  'image/webp',
  'image/avif',
  'image/bmp',
  'image/heic',
  'image/heif',
])

export const SAFE_VIDEO_MIME_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'video/3gpp',
])

export const SAFE_IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'avif',
  'bmp',
  'heic',
  'heif',
])

export const SAFE_VIDEO_EXTENSIONS = new Set([
  'mp4',
  'webm',
  'mov',
  'm4v',
  'ogv',
  '3gp',
])

export const BLOCKED_EXTENSIONS = new Set([
  'exe', 'dll', 'bat', 'cmd', 'com', 'msi', 'scr', 'pif',
  'sh', 'bash', 'zsh', 'ps1', 'vbs', 'vbe', 'wsf', 'hta',
  'php', 'phtml', 'jsp', 'asp', 'aspx', 'cgi', 'pl', 'py', 'rb',
  'js', 'mjs', 'cjs', 'ts', 'jsx', 'tsx',
  'html', 'htm', 'xhtml', 'svg', 'svgz', 'xml', 'swf', 'jar',
])

/** Max local upload sizes (cloud sync further caps videos at 620 KB & compresses images) */
export const MAX_IMAGE_UPLOAD_BYTES = 12 * 1024 * 1024 // 12 MB raw before compression
export const MAX_VIDEO_UPLOAD_BYTES = 25 * 1024 * 1024 // 25 MB local-only video
export const MAX_WALLPAPER_UPLOAD_BYTES = 10 * 1024 * 1024 // 10 MB custom wallpaper
export const MAX_JSON_IMPORT_BYTES = 5 * 1024 * 1024 // 5 MB JSON backup import

const UNSAFE_CSS_URL_CHARS = /["'\\)\r\n\0]/

/** Validate a URL strictly uses http: or https: and contains no control/whitespace chars */
export function sanitizeHttpUrl(raw: string | null | undefined, maxLen = 2048): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > maxLen) return null
  // Reject control characters and obvious dangerous schemes early
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return null
  if (/^(javascript|vbscript|data|file|ftp|blob):/i.test(trimmed)) return null
  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null
    return parsed.href
  } catch {
    return null
  }
}

/** Validate a URL safe for CSS `background-image: url("...")` (allows http(s), blob:, or safe raster data:) */
export function sanitizeCssImageUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 960_000) return null
  if (UNSAFE_CSS_URL_CHARS.test(trimmed)) return null

  if (trimmed.startsWith('blob:')) {
    try {
      const u = new URL(trimmed)
      return u.protocol === 'blob:' ? trimmed : null
    } catch {
      return null
    }
  }
  if (/^data:image\/(jpeg|jpg|png|gif|webp|avif|bmp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed
  }
  return sanitizeHttpUrl(trimmed)
}

/** Validate a relative app URL (prevents open redirect attacks) */
export function sanitizeRelativeUrl(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) return '/'
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return '/'
  return trimmed.slice(0, 240)
}

/** Strip path traversal, null bytes, and unsafe characters from user filenames */
export function sanitizeFilename(rawName: string): string {
  const base = String(rawName || 'file')
    .replace(/\\/g, '/')
    .split('/')
    .pop() || 'file'
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"/\\|?*]+/g, '_')
    .replace(/^\.+/, '')
    .trim()
  return (cleaned || 'file').slice(0, 120)
}

export function getFileExtension(filename: string): string {
  const clean = sanitizeFilename(filename).toLowerCase()
  const idx = clean.lastIndexOf('.')
  return idx >= 0 ? clean.slice(idx + 1) : ''
}

export type FileValidationResult =
  | { ok: true; kind: 'image' | 'video'; safeName: string; mimeType: string }
  | { ok: false; reason: string }

/** Strictly validate uploaded photo/video by BOTH extension and MIME type + max size */
export function validateMediaUpload(file: File, options?: { imageOnly?: boolean }): FileValidationResult {
  const safeName = sanitizeFilename(file.name)
  const ext = getFileExtension(safeName)
  const mime = (file.type || '').toLowerCase().trim()

  if (BLOCKED_EXTENSIONS.has(ext) || mime.includes('svg') || mime.includes('html') || mime.includes('javascript')) {
    return { ok: false, reason: `Blocked file type "${safeName}". Executables, scripts, HTML, and SVG files are not allowed.` }
  }

  const isSafeImg = SAFE_IMAGE_MIME_TYPES.has(mime) && (!ext || SAFE_IMAGE_EXTENSIONS.has(ext))
  const isSafeVid = !options?.imageOnly && SAFE_VIDEO_MIME_TYPES.has(mime) && (!ext || SAFE_VIDEO_EXTENSIONS.has(ext))

  if (!isSafeImg && !isSafeVid) {
    return {
      ok: false,
      reason: options?.imageOnly
        ? `Unsupported image format "${safeName}". Use JPG, PNG, GIF, WebP, or AVIF.`
        : `Unsupported file format "${safeName}". Use JPG, PNG, GIF, WebP, AVIF, MP4, WebM, or MOV.`,
    }
  }

  const kind: 'image' | 'video' = isSafeImg ? 'image' : 'video'
  const maxBytes = options?.imageOnly
    ? MAX_WALLPAPER_UPLOAD_BYTES
    : kind === 'image'
      ? MAX_IMAGE_UPLOAD_BYTES
      : MAX_VIDEO_UPLOAD_BYTES

  if (file.size <= 0 || file.size > maxBytes) {
    const mb = Math.round(maxBytes / (1024 * 1024))
    return { ok: false, reason: `"${safeName}" exceeds the maximum allowed size of ${mb} MB.` }
  }

  return { ok: true, kind, safeName, mimeType: mime }
}

/** Generate a safe, collision-free UUID storage key with no user input */
export function createSafeMediaStorageKey(): string {
  return `media_${crypto.randomUUID()}`
}

/** Neutralize spreadsheet formula injection (=, +, -, @, tab, CR) */
export function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '')
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str
  return `"${neutralized.replace(/"/g, '""')}"`
}

/** Validate a raster data URL (strictly blocks SVG/HTML data URIs) */
export function isSafeRasterOrVideoDataUrl(val: string): boolean {
  return /^data:(image\/(jpeg|jpg|png|gif|webp|avif|bmp|heic|heif)|video\/(mp4|webm|quicktime|ogg|3gpp));base64,[A-Za-z0-9+/=]+$/.test(
    val,
  )
}

/** Simple sliding-window client-side rate limiter (UX defense against double-clicks & spam) */
export function checkRateLimit(
  bucketKey: string,
  maxAttempts: number,
  windowMs: number,
): { allowed: true } | { allowed: false; retryAfterSec: number } {
  const storageKey = `day_rl_${bucketKey}`
  const now = Date.now()
  try {
    const raw = sessionStorage.getItem(storageKey)
    const timestamps = (raw ? (JSON.parse(raw) as number[]) : []).filter(
      (t) => Number.isFinite(t) && now - t < windowMs,
    )
    if (timestamps.length >= maxAttempts) {
      const oldest = Math.min(...timestamps)
      return { allowed: false, retryAfterSec: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)) }
    }
    timestamps.push(now)
    sessionStorage.setItem(storageKey, JSON.stringify(timestamps))
  } catch {
    // if sessionStorage is unavailable, allow request
  }
  return { allowed: true }
}

/** Sanitize tags array (bounds length & count) */
export function sanitizeTags(tags: unknown): string[] {
  if (!Array.isArray(tags)) return []
  return Array.from(
    new Set(
      tags
        .filter((t): t is string => typeof t === 'string')
        .map((t) => t.trim().slice(0, 40))
        .filter(Boolean),
    ),
  ).slice(0, 50)
}
