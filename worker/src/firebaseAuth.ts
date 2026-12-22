// Verifies Firebase ID tokens in Cloudflare Workers using Google's public JWKS (RS256)
import { base64UrlToBytes } from './webpush'

const FIREBASE_JWKS_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'

interface CachedJwks {
  keys: JsonWebKey[]
  expiresAt: number
}

let cachedJwks: CachedJwks | null = null

async function getGoogleJwks(): Promise<JsonWebKey[]> {
  if (cachedJwks && Date.now() < cachedJwks.expiresAt) return cachedJwks.keys
  const res = await fetch(FIREBASE_JWKS_URL)
  if (!res.ok) throw new Error('Failed to load Firebase JWKS')
  const json = (await res.json()) as { keys?: JsonWebKey[] }
  const keys = json.keys || []
  const maxAgeMatch = res.headers.get('cache-control')?.match(/max-age=(\d+)/)
  const ttlSec = maxAgeMatch ? Math.min(3600, Number(maxAgeMatch[1])) : 1800
  cachedJwks = { keys, expiresAt: Date.now() + ttlSec * 1000 }
  return keys
}

function decodeJsonSegment<T>(seg: string): T {
  const bytes = base64UrlToBytes(seg)
  return JSON.parse(new TextDecoder().decode(bytes)) as T
}

export async function verifyFirebaseIdToken(
  token: string,
  projectId: string,
): Promise<{ uid: string; email?: string }> {
  const parts = token.split('.')
  if (parts.length !== 3) throw new Error('Malformed token')
  const [headerSeg, payloadSeg, sigSeg] = parts

  const header = decodeJsonSegment<{ alg?: string; kid?: string }>(headerSeg)
  if (header.alg !== 'RS256' || !header.kid) throw new Error('Unsupported token algorithm')

  const payload = decodeJsonSegment<{
    iss?: string
    aud?: string
    sub?: string
    exp?: number
    iat?: number
    email?: string
  }>(payloadSeg)

  const nowSec = Math.floor(Date.now() / 1000)
  if (payload.aud !== projectId) throw new Error('Invalid token audience')
  if (payload.iss !== `https://securetoken.google.com/${projectId}`) throw new Error('Invalid token issuer')
  if (!payload.sub || typeof payload.sub !== 'string') throw new Error('Missing subject')
  if (!payload.exp || payload.exp <= nowSec) throw new Error('Token expired')
  if (payload.iat && payload.iat > nowSec + 300) throw new Error('Token issued in the future')

  const jwks = await getGoogleJwks()
  const jwk = jwks.find((k) => (k as { kid?: string }).kid === header.kid)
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

  return { uid: payload.sub, email: payload.email }
}
