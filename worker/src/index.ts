import { verifyFirebaseIdToken } from './firebaseAuth'
import { sendWebPush, validatePushSubscription, type PushSubscriptionJSON, type VapidKeys } from './webpush'

export interface Env {
  PUSH_STORE: KVNamespace
  FIREBASE_PROJECT_ID: string
  VAPID_PUBLIC_KEY: string
  VAPID_PRIVATE_JWK: string
  VAPID_SUBJECT: string
}

interface ReminderJob {
  jobId: string
  momentId: string
  title: string
  body: string
  triggerAt: number
  minutesBefore: number
  targetDate: string
  url: string
}

interface PushPrefs {
  vibrate?: boolean
  sound?: boolean
  requireInteraction?: boolean
}

interface StoredRecord {
  uid: string
  subKey: string
  subscription: PushSubscriptionJSON
  jobs: ReminderJob[]
  prefs: PushPrefs
  sentJobIds: string[]
  updatedAt: number
}

const MAX_REQUEST_BODY_BYTES = 128 * 1024 // 128 KB max JSON payload
const ALLOWED_ORIGINS = new Set([
  'https://days.sni.org.in',
  'https://days-sni-app.web.app',
  'https://days-sni-app.firebaseapp.com',
  'http://localhost:5173',
])

function corsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get('Origin') || ''
  const headers: Record<string, string> = {
    Vary: 'Origin',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store',
  }
  if (ALLOWED_ORIGINS.has(origin)) {
    headers['Access-Control-Allow-Origin'] = origin
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS'
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization'
    headers['Access-Control-Max-Age'] = '86400'
  }
  return headers
}

function jsonResponse(req: Request, body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...corsHeaders(req) },
  })
}

async function readJsonBounded<T>(req: Request): Promise<T> {
  const contentLength = Number(req.headers.get('content-length') || 0)
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_BODY_BYTES) {
    throw Object.assign(new Error('Payload too large'), { status: 413 })
  }
  const text = await req.text()
  if (text.length > MAX_REQUEST_BODY_BYTES) {
    throw Object.assign(new Error('Payload too large'), { status: 413 })
  }
  try {
    return JSON.parse(text) as T
  } catch {
    throw Object.assign(new Error('Invalid JSON body'), { status: 400 })
  }
}

function sanitizeRelativeUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) return '/'
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return '/'
  return trimmed.slice(0, 240)
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input))
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .slice(0, 24)
}

function getVapid(env: Env): VapidKeys {
  return {
    publicKey: env.VAPID_PUBLIC_KEY.trim(),
    privateJwk: JSON.parse(env.VAPID_PRIVATE_JWK.trim()) as JsonWebKey,
    subject: (env.VAPID_SUBJECT || 'mailto:support@sni.org.in').trim(),
  }
}

async function requireAuth(req: Request, env: Env): Promise<{ uid: string; email?: string }> {
  const auth = req.headers.get('Authorization') || ''
  if (!auth.startsWith('Bearer ')) throw Object.assign(new Error('Unauthorized'), { status: 401 })
  return verifyFirebaseIdToken(auth.slice(7).trim(), env.FIREBASE_PROJECT_ID)
}

/** Per-user sliding bucket rate limiter in KV (protects push/KV quotas from abuse) */
async function enforceRateLimit(
  env: Env,
  uid: string,
  action: 'sync' | 'test' | 'unsub',
  maxPerWindow: number,
  windowSec: number,
): Promise<boolean> {
  const bucket = Math.floor(Date.now() / (windowSec * 1000))
  const key = `rl:${action}:${uid}:${bucket}`
  const currentRaw = await env.PUSH_STORE.get(key)
  const count = currentRaw ? Number(currentRaw) || 0 : 0
  if (count >= maxPerWindow) return false
  await env.PUSH_STORE.put(key, String(count + 1), { expirationTtl: windowSec + 30 })
  return true
}

async function handleSync(req: Request, env: Env): Promise<Response> {
  const { uid } = await requireAuth(req, env)
  if (!(await enforceRateLimit(env, uid, 'sync', 30, 60))) {
    return jsonResponse(req, { error: 'Too many requests. Please wait a moment.' }, 429)
  }

  const body = await readJsonBounded<{
    subscription?: unknown
    jobs?: ReminderJob[]
    prefs?: PushPrefs
  }>(req)

  if (!validatePushSubscription(body.subscription)) {
    return jsonResponse(req, { error: 'Invalid or unsupported push subscription' }, 400)
  }

  const endpointHash = await sha256Hex(body.subscription.endpoint)
  const subKey = `sub:${uid}:${endpointHash}`

  const existing = (await env.PUSH_STORE.get(subKey, 'json')) as StoredRecord | null
  const sentJobIds = existing?.sentJobIds ?? []

  const cleanJobs = Array.isArray(body.jobs)
    ? body.jobs
        .filter((j) => j && typeof j.jobId === 'string' && typeof j.title === 'string' && Number.isFinite(j.triggerAt))
        .slice(0, 200)
        .map((j) => ({
          jobId: j.jobId.slice(0, 180),
          momentId: String(j.momentId || '').slice(0, 128),
          title: j.title.slice(0, 180),
          body: String(j.body || '').slice(0, 260),
          triggerAt: Math.floor(j.triggerAt),
          minutesBefore: Math.max(0, Math.min(43200, Math.round(Number(j.minutesBefore) || 0))),
          targetDate: String(j.targetDate || '').slice(0, 64),
          url: sanitizeRelativeUrl(j.url),
        }))
    : []

  const record: StoredRecord = {
    uid,
    subKey,
    subscription: body.subscription,
    jobs: cleanJobs,
    prefs: {
      vibrate: body.prefs?.vibrate !== false,
      sound: body.prefs?.sound !== false,
      requireInteraction: body.prefs?.requireInteraction !== false,
    },
    sentJobIds: sentJobIds.slice(-300),
    updatedAt: Date.now(),
  }

  await env.PUSH_STORE.put(subKey, JSON.stringify(record))
  return jsonResponse(req, { ok: true, queued: cleanJobs.length })
}

async function handleTest(req: Request, env: Env): Promise<Response> {
  const { uid } = await requireAuth(req, env)
  // Strict limit on test pushes to prevent notification spam
  if (!(await enforceRateLimit(env, uid, 'test', 6, 300))) {
    return jsonResponse(req, { error: 'Too many test notifications. Try again in a few minutes.' }, 429)
  }

  const body = await readJsonBounded<{ subscription?: unknown }>(req)
  if (!validatePushSubscription(body.subscription)) {
    return jsonResponse(req, { error: 'Invalid or unsupported push subscription' }, 400)
  }

  const res = await sendWebPush(
    body.subscription,
    {
      title: 'Day Lock-Screen Push',
      body: 'Live background push works even when your phone is locked & Day is closed!',
      tag: `day-remote-test-${Date.now()}`,
      url: '/',
      vibrate: true,
      sound: true,
      requireInteraction: true,
    },
    getVapid(env),
  )

  if (!res.ok) {
    return jsonResponse(req, { ok: false, error: 'Push delivery failed' }, 502)
  }
  return jsonResponse(req, { ok: true })
}

async function handleUnsubscribe(req: Request, env: Env): Promise<Response> {
  const { uid } = await requireAuth(req, env)
  if (!(await enforceRateLimit(env, uid, 'unsub', 20, 60))) {
    return jsonResponse(req, { error: 'Too many requests' }, 429)
  }

  const body = await readJsonBounded<{ endpoint?: string }>(req)
  if (!body.endpoint || typeof body.endpoint !== 'string') {
    return jsonResponse(req, { error: 'Missing endpoint' }, 400)
  }
  const endpointHash = await sha256Hex(body.endpoint)
  await env.PUSH_STORE.delete(`sub:${uid}:${endpointHash}`)
  return jsonResponse(req, { ok: true })
}

/** Runs every minute via Cron Trigger — wakes locked phones with due reminders! */
async function processDueReminders(env: Env): Promise<void> {
  const nowMs = Date.now()
  const graceMs = 15 * 60_000
  const vapid = getVapid(env)

  let cursor: string | undefined
  let totalChecked = 0
  let totalSent = 0

  do {
    const listed = await env.PUSH_STORE.list({ prefix: 'sub:', cursor, limit: 100 })
    for (const k of listed.keys) {
      totalChecked += 1
      const record = (await env.PUSH_STORE.get(k.name, 'json')) as StoredRecord | null
      if (!record || !validatePushSubscription(record.subscription)) continue

      const sentSet = new Set(record.sentJobIds || [])
      let dirty = false
      let expired = false

      for (const job of record.jobs || []) {
        if (sentSet.has(job.jobId)) continue
        if (job.triggerAt <= nowMs && nowMs - job.triggerAt <= graceMs) {
          const pushRes = await sendWebPush(
            record.subscription,
            {
              title: job.title,
              body: job.body,
              tag: job.jobId,
              momentId: job.momentId,
              url: sanitizeRelativeUrl(job.url),
              vibrate: record.prefs?.vibrate !== false,
              sound: record.prefs?.sound !== false,
              requireInteraction: record.prefs?.requireInteraction !== false,
            },
            vapid,
          )

          if (pushRes.ok) {
            sentSet.add(job.jobId)
            totalSent += 1
            dirty = true
          } else if (pushRes.expired) {
            expired = true
            break
          } else {
            console.log(JSON.stringify({ event: 'push_send_failed', status: pushRes.status }))
          }
        }
      }

      if (expired) {
        await env.PUSH_STORE.delete(k.name)
      } else if (dirty) {
        record.sentJobIds = Array.from(sentSet).slice(-300)
        record.jobs = record.jobs.filter((j) => j.triggerAt >= nowMs - 24 * 3600_000)
        await env.PUSH_STORE.put(k.name, JSON.stringify(record))
      }
    }

    cursor = listed.list_complete ? undefined : listed.cursor
  } while (cursor)

  console.log(JSON.stringify({ event: 'cron_tick', totalChecked, totalSent }))
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') {
      const origin = req.headers.get('Origin') || ''
      if (origin && !ALLOWED_ORIGINS.has(origin)) {
        return new Response(null, { status: 403 })
      }
      return new Response(null, { status: 204, headers: corsHeaders(req) })
    }

    const url = new URL(req.url)
    try {
      if (url.pathname === '/health' && req.method === 'GET') {
        return jsonResponse(req, { ok: true, service: 'day-push-worker' })
      }
      if (url.pathname === '/sync' && req.method === 'POST') {
        return await handleSync(req, env)
      }
      if (url.pathname === '/test' && req.method === 'POST') {
        return await handleTest(req, env)
      }
      if (url.pathname === '/unsubscribe' && req.method === 'POST') {
        return await handleUnsubscribe(req, env)
      }
      return jsonResponse(req, { error: 'Not found' }, 404)
    } catch (err) {
      const status = (err as { status?: number })?.status
      const msg = err instanceof Error ? err.message : ''
      const isAuth =
        status === 401 ||
        msg.includes('token') ||
        msg.includes('Token') ||
        msg.includes('Bearer') ||
        msg.includes('issuer') ||
        msg.includes('audience') ||
        msg.includes('signing key') ||
        msg.includes('Unauthorized')
      if (status === 400 || status === 413) {
        return jsonResponse(req, { error: msg }, status)
      }
      if (isAuth) {
        return jsonResponse(req, { error: 'Unauthorized' }, 401)
      }
      // Never leak stack traces, internal state, or KV errors to clients
      return jsonResponse(req, { error: 'Internal server error' }, 500)
    }
  },

  async scheduled(_controller: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
    ctx.waitUntil(processDueReminders(env))
  },
}
