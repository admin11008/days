// Pure Web Crypto implementation of RFC 8291 (aes128gcm) & RFC 8292 (VAPID ES256)
// Works natively in Cloudflare Workers & Node 20+ with zero Node polyfills.

export interface PushSubscriptionJSON {
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
}

export interface VapidKeys {
  publicKey: string // base64url uncompressed 65-byte P-256 point
  privateJwk: JsonWebKey
  subject: string // mailto:... or https://...
}

const encoder = new TextEncoder()

/** Strict allowlist of legitimate browser Web Push service hosts (prevents SSRF) */
const EXACT_PUSH_HOSTS = new Set([
  'fcm.googleapis.com',
  'android.googleapis.com',
])

const SUFFIX_PUSH_HOSTS = [
  '.push.services.mozilla.com',
  '.push.apple.com',
  '.notify.windows.com',
  '.push.samsung.com',
]

export function isAllowedPushEndpoint(rawEndpoint: string): boolean {
  if (typeof rawEndpoint !== 'string' || rawEndpoint.length > 2048) return false
  let u: URL
  try {
    u = new URL(rawEndpoint)
  } catch {
    return false
  }
  if (u.protocol !== 'https:') return false
  if (u.username || u.password) return false
  if (u.port && u.port !== '443') return false
  const host = u.hostname.toLowerCase()
  if (EXACT_PUSH_HOSTS.has(host)) return true
  return SUFFIX_PUSH_HOSTS.some((suffix) => host.endsWith(suffix) && host.length > suffix.length)
}

export function validatePushSubscription(sub: unknown): sub is PushSubscriptionJSON {
  if (!sub || typeof sub !== 'object') return false
  const s = sub as Partial<PushSubscriptionJSON>
  if (!s.endpoint || !isAllowedPushEndpoint(s.endpoint)) return false
  if (!s.keys || typeof s.keys.p256dh !== 'string' || typeof s.keys.auth !== 'string') return false
  try {
    const p256dh = base64UrlToBytes(s.keys.p256dh)
    const auth = base64UrlToBytes(s.keys.auth)
    // Uncompressed P-256 public key is 65 bytes (0x04 || x || y), auth secret is 16 bytes
    if (p256dh.length !== 65 || p256dh[0] !== 0x04) return false
    if (auth.length !== 16) return false
    return true
  } catch {
    return false
  }
}

export function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function base64UrlToBytes(str: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (str.length % 4)) % 4)
  const b64 = (str + padding).replace(/-/g, '+').replace(/_/g, '/')
  const bin = atob(b64)
  const buf = new ArrayBuffer(bin.length)
  const out = new Uint8Array(buf)
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i)
  return out
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = arrays.reduce((sum, a) => sum + a.length, 0)
  const buf = new ArrayBuffer(total)
  const out = new Uint8Array(buf)
  let offset = 0
  for (const a of arrays) {
    out.set(a, offset)
    offset += a.length
  }
  return out
}

async function hmacSha256(keyBytes: Uint8Array<ArrayBuffer>, data: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
  const key = await crypto.subtle.importKey(
    'raw',
    keyBytes,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const sig = await crypto.subtle.sign('HMAC', key, data)
  return new Uint8Array(sig)
}

async function hkdfExpand(prk: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, length: number): Promise<Uint8Array<ArrayBuffer>> {
  const input = concatBytes(info, new Uint8Array([1]))
  const okm = await hmacSha256(prk, input)
  return new Uint8Array(okm.slice(0, length).buffer.slice(0, length))
}

let cachedSignKey: { jwkStr: string; key: CryptoKey } | null = null

async function getVapidSigningKey(privateJwk: JsonWebKey): Promise<CryptoKey> {
  const jwkStr = JSON.stringify(privateJwk)
  if (cachedSignKey && cachedSignKey.jwkStr === jwkStr) return cachedSignKey.key
  const key = await crypto.subtle.importKey(
    'jwk',
    privateJwk,
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  )
  cachedSignKey = { jwkStr, key }
  return key
}

async function createVapidJwt(endpoint: string, vapid: VapidKeys): Promise<string> {
  const origin = new URL(endpoint).origin
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600
  const header = bytesToBase64Url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const payload = bytesToBase64Url(encoder.encode(JSON.stringify({ aud: origin, exp, sub: vapid.subject })))
  const unsigned = `${header}.${payload}`

  const key = await getVapidSigningKey(vapid.privateJwk)
  const sigBuf = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    encoder.encode(unsigned),
  )
  // Web Crypto ECDSA returns IEEE P1363 raw 64-byte (r || s) directly — exact JWS ES256 format.
  return `${unsigned}.${bytesToBase64Url(new Uint8Array(sigBuf))}`
}

async function encryptWebPushPayload(
  payloadJson: string,
  uaPublicBytes: Uint8Array<ArrayBuffer>,
  authSecretBytes: Uint8Array<ArrayBuffer>,
): Promise<Uint8Array<ArrayBuffer>> {
  const asKeys = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'])
  const asPublicRaw = new Uint8Array(await crypto.subtle.exportKey('raw', asKeys.publicKey))

  const uaKey = await crypto.subtle.importKey(
    'raw',
    uaPublicBytes,
    { name: 'ECDH', namedCurve: 'P-256' },
    false,
    [],
  )
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'ECDH', public: uaKey }, asKeys.privateKey, 256),
  )

  const prkKey = await hmacSha256(authSecretBytes, ecdhSecret)
  const keyInfo = concatBytes(encoder.encode('WebPush: info\0'), uaPublicBytes, asPublicRaw)
  const ikm = await hkdfExpand(prkKey, keyInfo, 32)

  const salt = new Uint8Array(new ArrayBuffer(16))
  crypto.getRandomValues(salt)
  const prk = await hmacSha256(salt, ikm)
  const cek = await hkdfExpand(prk, encoder.encode('Content-Encoding: aes128gcm\0'), 16)
  const nonce = await hkdfExpand(prk, encoder.encode('Content-Encoding: nonce\0'), 12)

  const plaintext = concatBytes(encoder.encode(payloadJson), new Uint8Array([2]))
  const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, ['encrypt'])
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plaintext),
  )

  const header = new Uint8Array(new ArrayBuffer(21))
  header.set(salt, 0)
  new DataView(header.buffer).setUint32(16, 4096, false)
  header[20] = asPublicRaw.length

  return concatBytes(header, asPublicRaw, ciphertext)
}

export async function sendWebPush(
  sub: PushSubscriptionJSON,
  payload: Record<string, unknown>,
  vapid: VapidKeys,
): Promise<{ ok: boolean; status: number; expired: boolean; error?: string }> {
  if (!validatePushSubscription(sub)) {
    return { ok: false, status: 400, expired: true, error: 'Invalid or disallowed push subscription' }
  }

  const uaPublic = base64UrlToBytes(sub.keys.p256dh)
  const authSecret = base64UrlToBytes(sub.keys.auth)
  const body = await encryptWebPushPayload(JSON.stringify(payload), uaPublic, authSecret)
  const jwt = await createVapidJwt(sub.endpoint, vapid)

  // `redirect: 'error'` prevents push endpoint redirects from becoming SSRF
  const res = await fetch(sub.endpoint, {
    method: 'POST',
    redirect: 'error',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Encoding': 'aes128gcm',
      TTL: '86400',
      Urgency: 'high',
      Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
    },
    body,
  })

  if (res.status === 200 || res.status === 201 || res.status === 202) {
    return { ok: true, status: res.status, expired: false }
  }

  const expired = res.status === 404 || res.status === 410
  return { ok: false, status: res.status, expired, error: `Push service returned HTTP ${res.status}` }
}
