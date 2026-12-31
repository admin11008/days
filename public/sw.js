/* Day — service worker (offline shell + live update + lock-screen Web Push & reminders) */
const CACHE = 'day-cache-v15'
const CORE = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/favicon.svg',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
]

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(CORE))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') {
    self.skipWaiting()
  }
})

/** Ensure notification URLs only navigate to safe same-origin relative paths */
function sanitizeNotificationUrl(raw) {
  if (typeof raw !== 'string') return '/'
  const trimmed = raw.trim()
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) return '/'
  return trimmed.slice(0, 240)
}

/** Lock-screen Web Push handler (fires even when phone is locked & app is closed) */
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Day Reminder',
    body: 'You have an upcoming moment.',
    url: '/',
    tag: 'day-push',
    momentId: null,
    vibrate: true,
    sound: true,
    requireInteraction: true,
  }

  if (event.data) {
    try {
      const parsed = event.data.json()
      if (parsed && typeof parsed === 'object') {
        payload = {
          title: typeof parsed.title === 'string' ? parsed.title.slice(0, 180) : payload.title,
          body: typeof parsed.body === 'string' ? parsed.body.slice(0, 260) : payload.body,
          url: sanitizeNotificationUrl(parsed.url),
          tag: typeof parsed.tag === 'string' ? parsed.tag.slice(0, 180) : payload.tag,
          momentId: typeof parsed.momentId === 'string' ? parsed.momentId.slice(0, 128) : null,
          vibrate: parsed.vibrate !== false,
          sound: parsed.sound !== false,
          requireInteraction: parsed.requireInteraction !== false,
        }
      }
    } catch {
      try {
        payload.body = (event.data.text() || payload.body).slice(0, 260)
      } catch {
        // ignore
      }
    }
  }

  const options = {
    body: payload.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: payload.tag || 'day-reminder',
    renotify: true,
    requireInteraction: payload.requireInteraction !== false,
    silent: payload.sound === false,
    vibrate: payload.vibrate !== false ? [220, 100, 220, 100, 300] : undefined,
    actions: [
      { action: 'open', title: 'Open Day' },
      { action: 'snooze', title: 'Snooze 10m' },
    ],
    data: {
      url: payload.url || '/',
      momentId: payload.momentId || null,
      title: payload.title,
      body: payload.body,
    },
  }

  event.waitUntil(self.registration.showNotification(payload.title, options))
})

/** Handle notification tap & Snooze 10m button */
self.addEventListener('notificationclick', (event) => {
  const notif = event.notification
  const data = notif.data || {}
  const action = event.action
  notif.close()

  if (action === 'snooze') {
    event.waitUntil(
      self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
        if (clients.length > 0) {
          clients[0].postMessage({
            type: 'SNOOZE_REMINDER',
            momentId: data.momentId || null,
            title: data.title || notif.title,
            body: data.body || notif.body,
            delayMs: 10 * 60_000,
          })
          return
        }
        // Fallback when no tab is open: re-show locally after brief wait? OS suspends SW timers,
        // so store intent for next open via URL parameter if needed.
      }),
    )
    return
  }

  const targetUrl = sanitizeNotificationUrl(data.url)
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          if (data.momentId) {
            client.postMessage({ type: 'OPEN_MOMENT', momentId: data.momentId })
          }
          return client.focus()
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl)
      }
      return undefined
    }),
  )
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  // Never intercept Firebase Auth handler / reserved URLs
  if (url.pathname.startsWith('/__/')) return

  // App navigations: network first, fall back to cached shell when offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone()
          caches.open(CACHE).then((c) => c.put('/index.html', copy))
          return res
        })
        .catch(() => caches.match('/index.html')),
    )
    return
  }

  // Static hashed assets & icons: cache first
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone()
              caches.open(CACHE).then((c) => c.put(req, copy))
            }
            return res
          }),
      ),
    )
  }
})
