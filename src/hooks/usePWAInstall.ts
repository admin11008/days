import { useSyncExternalStore } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let installed = false
let popupOpen = false
let updateReady = false
let waitingWorker: ServiceWorker | null = null
let version = 0
const listeners = new Set<() => void>()

function emit() {
  version += 1
  listeners.forEach((l) => l())
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    window.matchMedia?.('(display-mode: minimal-ui)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

export function isIOS(): boolean {
  if (typeof navigator === 'undefined') return false
  const ua = navigator.userAgent
  return (
    /iphone|ipad|ipod/i.test(ua) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
}

export function isMobileOrTablet(): boolean {
  if (typeof window === 'undefined') return false
  return window.matchMedia?.('(pointer: coarse)').matches || window.innerWidth < 1024
}

/** Call once before React renders so we never miss install or live-update events */
export function initPWAInstall() {
  installed = isStandalone()

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e as BeforeInstallPromptEvent
    emit()
  })

  window.addEventListener('appinstalled', () => {
    installed = true
    deferredPrompt = null
    popupOpen = false
    emit()
  })

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    let refreshing = false
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (refreshing) return
      refreshing = true
      window.location.reload()
    })

    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          const checkForWaiting = () => {
            if (reg.waiting && navigator.serviceWorker.controller) {
              waitingWorker = reg.waiting
              updateReady = true
              emit()
            }
          }
          checkForWaiting()

          reg.addEventListener('updatefound', () => {
            const installing = reg.installing
            if (!installing) return
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                waitingWorker = installing
                updateReady = true
                emit()
              }
            })
          })

          // Check for new app deployments when user returns to tab or every 60s
          const triggerCheck = () => void reg.update().catch(() => undefined)
          document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') triggerCheck()
          })
          window.setInterval(triggerCheck, 60_000)
        })
        .catch(() => {
          // ignore registration failures
        })
    })
  }
}

export function applyAppUpdate() {
  if (waitingWorker) {
    waitingWorker.postMessage({ type: 'SKIP_WAITING' })
  } else {
    window.location.reload()
  }
}

export function dismissAppUpdate() {
  updateReady = false
  emit()
}

export function openInstallPopup() {
  popupOpen = true
  emit()
}

export function closeInstallPopup() {
  popupOpen = false
  emit()
}

export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable'
  const evt = deferredPrompt
  await evt.prompt()
  const choice = await evt.userChoice
  deferredPrompt = null
  if (choice.outcome === 'accepted') {
    installed = true
    popupOpen = false
  }
  emit()
  return choice.outcome
}

function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function usePWAInstall() {
  useSyncExternalStore(subscribe, () => version)
  return {
    canPrompt: deferredPrompt !== null,
    installed,
    popupOpen,
    updateReady,
    ios: isIOS(),
  }
}
