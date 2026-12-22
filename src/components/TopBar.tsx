import { useState, useRef, useEffect } from 'react'
import {
  Bell,
  Calculator,
  CalendarDays,
  Clock,
  LogOut,
  Moon,
  Palette,
  Plus,
  Search,
  Settings,
  Sun,
  User as UserIcon,
  X,
} from 'lucide-react'
import { useTheme } from '../contexts/ThemeContext'
import { useAuth } from '../contexts/AuthContext'
import { InstallButton } from './InstallPrompt'

interface TopBarProps {
  search: string
  onSearchChange: (val: string) => void
  onOpenMobileSidebar: () => void
  onNewMoment: () => void
  onOpenCalendar: () => void
  onOpenCalculator: () => void
  onOpenWallpapers: () => void
  onOpenSettings: () => void
  onOpenAuth: () => void
  notificationsActive?: boolean
}

export function TopBar({
  search,
  onSearchChange,
  onOpenMobileSidebar,
  onNewMoment,
  onOpenCalendar,
  onOpenCalculator,
  onOpenWallpapers,
  onOpenSettings,
  onOpenAuth,
  notificationsActive = false,
}: TopBarProps) {
  const { mode, toggleMode } = useTheme()
  const { user, signOut } = useAuth()
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', onDocClick)
    return () => document.removeEventListener('mousedown', onDocClick)
  }, [])

  const initials = user?.displayName
    ? user.displayName
        .split(' ')
        .map((s) => s[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'D'

  return (
    <header className="glass-panel sticky top-2 z-30 flex items-center gap-2 rounded-2xl px-2.5 py-2 sm:top-4 sm:gap-3 sm:px-4 sm:py-2.5">
      {/* Mobile brand (opens menu) */}
      <button
        type="button"
        onClick={onOpenMobileSidebar}
        className="flex shrink-0 cursor-pointer items-center gap-1.5 lg:hidden"
        aria-label="Open menu"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-600 text-white shadow-md">
          <Clock className="h-5 w-5" />
        </span>
        <span className="hidden text-base font-extrabold text-slate-900 sm:inline dark:text-white">Day</span>
      </button>

      {/* Search bar */}
      <div className="relative flex-1">
        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search moments..."
          className="w-full rounded-xl bg-slate-900/5 py-2 pr-8 pl-9 text-sm text-slate-900 placeholder:text-slate-500 outline-none focus:ring-2 focus:ring-indigo-500/40 dark:bg-white/8 dark:text-white dark:placeholder:text-slate-400"
        />
        {search && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded-md p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
            aria-label="Clear search"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onOpenCalendar}
          className="glass-subtle hidden cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition lg:inline-flex dark:text-slate-200"
          title="Calendar & Yearly Tracker"
        >
          <CalendarDays className="h-4 w-4 text-emerald-500" />
          <span className="hidden xl:inline">Calendar</span>
        </button>

        <button
          type="button"
          onClick={onOpenCalculator}
          className="glass-subtle hidden cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition lg:inline-flex dark:text-slate-200"
          title="Quick Date Calculator"
        >
          <Calculator className="h-4 w-4 text-sky-500" />
          <span className="hidden xl:inline">Calculator</span>
        </button>

        <InstallButton />

        <button
          type="button"
          onClick={onOpenSettings}
          className="glass-subtle relative cursor-pointer rounded-xl p-2 text-slate-700 transition dark:text-slate-200"
          title={notificationsActive ? 'Notifications active (Settings)' : 'Enable notifications & reminders'}
          aria-label="Notifications and settings"
        >
          <Bell className={`h-4 w-4 ${notificationsActive ? 'text-emerald-500' : 'text-violet-500'}`} />
          {notificationsActive && (
            <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-emerald-400 ring-2 ring-white dark:ring-slate-900" />
          )}
        </button>

        <button
          type="button"
          onClick={onOpenWallpapers}
          className="glass-subtle inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 transition dark:text-slate-200"
          title="Wallpapers & Backgrounds"
        >
          <Palette className="h-4 w-4 text-pink-500" />
          <span className="hidden xl:inline">Wallpapers</span>
        </button>

        <button
          type="button"
          onClick={toggleMode}
          className="glass-subtle cursor-pointer rounded-xl p-2 text-slate-700 transition dark:text-slate-200"
          title={mode === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label="Toggle theme"
        >
          {mode === 'dark' ? (
            <Sun className="h-4 w-4 text-amber-400" />
          ) : (
            <Moon className="h-4 w-4 text-indigo-600" />
          )}
        </button>

        <button
          type="button"
          onClick={onNewMoment}
          className="hidden cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-600 px-3 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110 sm:px-3.5 sm:text-sm lg:inline-flex"
        >
          <Plus className="h-4 w-4" />
          <span className="hidden sm:inline">New Moment</span>
        </button>

        {/* User Avatar Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            type="button"
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 text-xs font-bold text-white ring-2 ring-white/40 transition hover:scale-105 dark:ring-white/20"
            title={user?.displayName || 'Account'}
          >
            {user?.photoURL ? (
              <img src={user.photoURL} alt={user.displayName} className="h-full w-full object-cover" />
            ) : (
              initials
            )}
          </button>

          {menuOpen && (
            <div className="glass-panel-strong absolute right-0 mt-2 w-60 overflow-hidden rounded-2xl p-1.5 shadow-2xl">
              <div className="border-b border-slate-200/70 px-3 py-2.5 dark:border-white/10">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {user?.displayName}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                  {user?.email}
                </p>
                <span className="mt-1.5 inline-flex rounded-full bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 uppercase dark:text-indigo-300">
                  {user?.provider === 'google'
                    ? 'Google Login'
                    : user?.provider === 'password'
                      ? 'Email Account'
                      : 'Guest Mode'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  onOpenSettings()
                }}
                className="mt-1 flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-900/5 dark:text-slate-200 dark:hover:bg-white/10"
              >
                <Settings className="h-4 w-4" />
                Account &amp; Backup Settings
              </button>
              {user?.provider === 'guest' && (
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false)
                    onOpenAuth()
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-indigo-600 hover:bg-indigo-500/10 dark:text-indigo-300"
                >
                  <UserIcon className="h-4 w-4" />
                  Sign In with Google / Email
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMenuOpen(false)
                  void signOut()
                }}
                className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  )
}
