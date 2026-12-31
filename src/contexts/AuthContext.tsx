import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updateProfile,
} from 'firebase/auth'
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase'
import type { UserProfile } from '../types'

interface LocalAccountRecord {
  uid: string
  email: string
  displayName: string
  passwordHash: string
  salt: string
  provider: 'password' | 'google'
  photoURL?: string
}

const LOCAL_ACCOUNTS_KEY = 'days_local_accounts_v1'
const LOCAL_SESSION_KEY = 'days_local_session_v1'

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveBits'],
  )
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: enc.encode(saltHex),
      iterations: 100_000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  )
  return Array.from(new Uint8Array(bits))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function generateSaltHex(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

function readLocalAccounts(): LocalAccountRecord[] {
  try {
    const raw = localStorage.getItem(LOCAL_ACCOUNTS_KEY)
    return raw ? (JSON.parse(raw) as LocalAccountRecord[]) : []
  } catch {
    return []
  }
}

function writeLocalAccounts(records: LocalAccountRecord[]) {
  localStorage.setItem(LOCAL_ACCOUNTS_KEY, JSON.stringify(records))
}

function friendlyAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (msg.includes('auth/invalid-credential') || msg.includes('auth/wrong-password')) {
    return 'Incorrect email or password.'
  }
  if (msg.includes('auth/user-not-found')) {
    return 'No account found with that email.'
  }
  if (msg.includes('auth/email-already-in-use')) {
    return 'An account with this email already exists.'
  }
  if (msg.includes('auth/weak-password')) {
    return 'Password should be at least 6 characters.'
  }
  if (msg.includes('auth/popup-closed-by-user')) {
    return 'Google sign-in popup was closed before completing.'
  }
  if (msg.includes('auth/popup-blocked')) {
    return 'Google sign-in popup was blocked by your browser. Please allow popups and try again.'
  }
  if (msg.includes('auth/network-request-failed')) {
    return 'Network error while connecting to Firebase. Please check your internet connection.'
  }
  if (msg.includes('auth/too-many-requests')) {
    return 'Too many attempts. Please wait a moment and try again.'
  }
  if (msg.includes('auth/unauthorized-domain')) {
    return 'This domain is not authorized in Firebase Auth settings.'
  }
  return 'Authentication failed. Please check your details and try again.'
}

interface AuthContextValue {
  user: UserProfile | null
  loading: boolean
  isFirebaseReady: boolean
  signInWithGoogle: (demoEmail?: string, demoName?: string) => Promise<void>
  signInWithEmail: (email: string, password: string) => Promise<void>
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>
  resetPassword: (email: string) => Promise<string>
  continueAsGuest: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (isFirebaseConfigured && auth) {
      const unsub = onAuthStateChanged(auth, (fbUser) => {
        if (fbUser) {
          const isGoogle = fbUser.providerData.some((p) => p.providerId === 'google.com')
          setUser({
            uid: fbUser.uid,
            email: fbUser.email || '',
            displayName: fbUser.displayName || fbUser.email?.split('@')[0] || 'User',
            photoURL: fbUser.photoURL || undefined,
            provider: isGoogle ? 'google' : 'password',
            isLocalDemo: false,
          })
        } else {
          // Check if user chose guest mode
          try {
            const raw = localStorage.getItem(LOCAL_SESSION_KEY)
            if (raw) {
              const parsed = JSON.parse(raw) as UserProfile
              if (parsed.provider === 'guest') {
                setUser(parsed)
                setLoading(false)
                return
              }
            }
          } catch {
            // ignore
          }
          setUser(null)
        }
        setLoading(false)
      })
      return () => unsub()
    }

    // Local-first mode session restore
    try {
      const raw = localStorage.getItem(LOCAL_SESSION_KEY)
      if (raw) {
        setUser(JSON.parse(raw) as UserProfile)
      }
    } catch {
      // ignore
    }
    setLoading(false)
  }, [])

  const persistLocalSession = (profile: UserProfile | null) => {
    if (profile) {
      localStorage.setItem(LOCAL_SESSION_KEY, JSON.stringify(profile))
    } else {
      localStorage.removeItem(LOCAL_SESSION_KEY)
    }
    setUser(profile)
  }

  const signInWithGoogle = async (demoEmail?: string, demoName?: string) => {
    if (isFirebaseConfigured && auth && googleProvider) {
      const win = window as { __daySuppressIntroUntil?: number }
      win.__daySuppressIntroUntil = Date.now() + 90_000
      try {
        await signInWithPopup(auth, googleProvider)
        return
      } catch (err) {
        throw new Error(friendlyAuthError(err))
      } finally {
        win.__daySuppressIntroUntil = Date.now() + 2_500
      }
    }

    // Local-first Google account demo flow (when Firebase env keys are not added yet)
    const email = (demoEmail || 'you@gmail.com').trim().toLowerCase()
    const displayName = (demoName || email.split('@')[0]).trim()
    const accounts = readLocalAccounts()
    let existing = accounts.find((a) => a.email === email)
    if (!existing) {
      existing = {
        uid: `google_${btoa(email).replace(/[^a-zA-Z0-9]/g, '').slice(0, 16)}`,
        email,
        displayName,
        passwordHash: '',
        salt: '',
        provider: 'google',
      }
      accounts.push(existing)
      writeLocalAccounts(accounts)
    }
    persistLocalSession({
      uid: existing.uid,
      email: existing.email,
      displayName: existing.displayName,
      provider: 'google',
      isLocalDemo: true,
    })
  }

  const signInWithEmail = async (email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail || !password) {
      throw new Error('Please enter both email and password.')
    }
    if (isFirebaseConfigured && auth) {
      try {
        await signInWithEmailAndPassword(auth, cleanEmail, password)
        return
      } catch (err) {
        throw new Error(friendlyAuthError(err))
      }
    }

    const accounts = readLocalAccounts()
    const record = accounts.find((a) => a.email === cleanEmail && a.provider === 'password')
    if (!record) {
      throw new Error('No local account found with that email. Switch to Sign Up to create one.')
    }
    const candidateHash = await hashPassword(password, record.salt)
    if (candidateHash !== record.passwordHash) {
      throw new Error('Incorrect password. Please try again.')
    }
    persistLocalSession({
      uid: record.uid,
      email: record.email,
      displayName: record.displayName,
      provider: 'password',
      isLocalDemo: true,
    })
  }

  const signUpWithEmail = async (name: string, email: string, password: string) => {
    const cleanEmail = email.trim().toLowerCase()
    const cleanName = name.trim() || cleanEmail.split('@')[0]
    if (!cleanEmail || !cleanEmail.includes('@')) {
      throw new Error('Please enter a valid email address.')
    }
    if (password.length < 6) {
      throw new Error('Password must be at least 6 characters long.')
    }
    if (isFirebaseConfigured && auth) {
      try {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password)
        await updateProfile(cred.user, { displayName: cleanName })
        setUser({
          uid: cred.user.uid,
          email: cred.user.email || cleanEmail,
          displayName: cleanName,
          provider: 'password',
          isLocalDemo: false,
        })
        return
      } catch (err) {
        throw new Error(friendlyAuthError(err))
      }
    }

    const accounts = readLocalAccounts()
    if (accounts.some((a) => a.email === cleanEmail && a.provider === 'password')) {
      throw new Error('An account with this email already exists. Please Sign In.')
    }
    const salt = generateSaltHex()
    const passwordHash = await hashPassword(password, salt)
    const record: LocalAccountRecord = {
      uid: `local_${crypto.randomUUID().slice(0, 12)}`,
      email: cleanEmail,
      displayName: cleanName,
      passwordHash,
      salt,
      provider: 'password',
    }
    accounts.push(record)
    writeLocalAccounts(accounts)
    persistLocalSession({
      uid: record.uid,
      email: record.email,
      displayName: record.displayName,
      provider: 'password',
      isLocalDemo: true,
    })
  }

  const resetPassword = async (email: string): Promise<string> => {
    const cleanEmail = email.trim().toLowerCase()
    if (!cleanEmail) throw new Error('Enter your email address first.')
    if (isFirebaseConfigured && auth) {
      try {
        await sendPasswordResetEmail(auth, cleanEmail)
        return `Password reset link sent to ${cleanEmail}.`
      } catch (err) {
        throw new Error(friendlyAuthError(err))
      }
    }
    return 'In Local Demo mode, passwords are stored only in your browser. Create a new local account or connect Firebase in Settings for real email reset links.'
  }

  const continueAsGuest = () => {
    persistLocalSession({
      uid: 'guest_workspace',
      email: 'guest@local.app',
      displayName: 'Guest Explorer',
      provider: 'guest',
      isLocalDemo: true,
    })
  }

  const signOut = async () => {
    if (isFirebaseConfigured && auth && user && !user.isLocalDemo) {
      await fbSignOut(auth)
    }
    persistLocalSession(null)
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isFirebaseReady: isFirebaseConfigured,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        resetPassword,
        continueAsGuest,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
