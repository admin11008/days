import { useSyncExternalStore } from 'react'

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferredPrompt: BeforeInstallPromptEvent | null = null
let installed = false
let popupOpen = false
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

/** Call once before React renders so we never miss the browser's install event */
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
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js').catch(() => {
        // ignore registration failures
      })
    })
  }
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
    ios: isIOS(),
  }
}
