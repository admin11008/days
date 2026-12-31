// Verifies Firebase ID tokens in Cloudflare Workers using Google's public JWKS (RS256)
import { base64UrlToBytes } from './webpush'

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

interface CachedJwks {
  keys: JsonWebKey[]
  expiresAt: number
  fetchedAt: number
}

let cachedJwks: CachedJwks | null = null

async function getGoogleJwks(forceRefresh = false): Promise<JsonWebKey[]> {
  const now = Date.now()
  if (!forceRefresh && cachedJwks && now < cachedJwks.expiresAt) {
    return cachedJwks.keys
  }
  // Avoid hammering Google's JWKS endpoint if an attacker sends bogus `kid` values
  if (forceRefresh && cachedJwks && now - cachedJwks.fetchedAt < 60_000) {
    return cachedJwks.keys
  }
  const res = await fetch(FIREBASE_JWKS_URL)
  if (!res.ok) throw new Error('Failed to load signing keys')
  const json = (await res.json()) as { keys?: JsonWebKey[] }
  const keys = Array.isArray(json.keys) ? json.keys : []
  const maxAgeMatch = res.headers.get('cache-control')?.match(/max-age=(\d+)/)
  const ttlSec = maxAgeMatch ? Math.min(3600, Number(maxAgeMatch[1])) : 1800
  cachedJwks = { keys, expiresAt: now + ttlSec * 1000, fetchedAt: now }
  return keys
}

function decodeJsonSegment<T>(seg: string): T {
  const bytes = base64UrlToBytes(seg)
  return JSON.parse(new TextDecoder().decode(bytes)) as T
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string,
): Promise<{ uid: string; email?: string; emailVerified?: boolean }> {
  if (!token || token.length > 8192) throw new Error('Invalid token')
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Malformed token')
  const [headerSeg, payloadSeg, sigSeg] = parts

  const header = decodeJsonSegment<{ alg?: string; kid?: string }>(headerSeg)
  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid) {
    throw new Error('Unsupported token algorithm')
  }

  const payload = decodeJsonSegment<{
    iss?: string
    aud?: string
    sub?: string
    exp?: number
    iat?: number
    auth_time?: number
    email?: string
    email_verified?: boolean
  }>(payloadSeg)

  const nowSec = Math.floor(Date.now() / 1000)
  if (payload.aud !== projectId) throw new Error('Invalid token audience')
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Invalid token issuer')
  if (!payload.sub || typeof payload.sub !== 'string' || payload.sub.length > 128) {
    throw new Error('Invalid token subject')
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) throw new Error('Token expired')
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    throw new Error('Invalid token issue time')
  }
  if (typeof payload.auth_time === 'number' && payload.auth_time > nowSec + 300) {
    throw new Error('Invalid token auth time')
  }

  let jwks = await getGoogleJwks(false)
  let jwk = jwks.find((k) => (k as { kid?: string }).kid === header.kid)
  if (!jwk) {
    // Handle routine key rotation (rate-limited inside getGoogleJwks)
    jwks = await getGoogleJwks(true)
    jwk = jwks.find((k) => (k as { kid?: string }).kid === header.kid)
  }
  if (!jwk) throw new Error('Unknown signing key')

  const cryptoKey = await crypto.subtle.importKey(
    'jwk',
    jwk,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['verify'],
  )
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    cryptoKey,
    base64UrlToBytes(sigSeg),
    new TextEncoder().encode(`${headerSeg}.${payloadSeg}`),
  )
  if (!valid) throw new Error('Invalid token signature')

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: Boolean(payload.email_verified),
  }
}
