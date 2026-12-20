import {
  CalendarClock,
  Clock,
  FolderPlus,
  History,
  Layers,
  Pencil,
  Pin,
  PlaySquare,
  Sparkles,
  Trash2,
  X,
  Folder as FolderIcon,
  Sun,
} from 'lucide-react'
import type { Folder, MomentItem, SmartFilter } from '../types'
import { isSameLocalDay } from '../lib/timeUtils'

interface SidebarProps {
  moments: MomentItem[]
  folders: Folder[]
  now: number
  selectedSmart: SmartFilter
  selectedFolderId: string | null
  onSelectSmart: (filter: SmartFilter) => void
  onSelectFolder: (folderId: string | null) => void
  onCreateFolder: () => void
  onEditFolder: (folder: Folder) => void
  onDeleteFolder: (folder: Folder) => void
  mobileOpen: boolean
  onCloseMobile: () => void
  isFirebaseReady: boolean
  onOpenSettings: () => void
}

export function Sidebar({
  moments,
  folders,
  now,
  selectedSmart,
  selectedFolderId,
  onSelectSmart,
  onSelectFolder,
  onCreateFolder,
  onEditFolder,
  onDeleteFolder,
  mobileOpen,
  onCloseMobile,
  isFirebaseReady,
  onOpenSettings,
}: SidebarProps) {
  const counts = {
    all: moments.length,
    upcoming: moments.filter((m) => new Date(m.targetDate).getTime() >= now).length,
    past: moments.filter((m) => new Date(m.targetDate).getTime() < now).length,
    today: moments.filter((m) => isSameLocalDay(m.targetDate, now)).length,
    pinned: moments.filter((m) => m.pinned).length,
    media: moments.filter((m) => m.media.length > 0 || m.links.length > 0).length,
  }

  const uncategorizedCount = moments.filter((m) => !m.folderId).length

  const smartItems: Array<{
    id: SmartFilter
    label: string
    icon: typeof Layers
    count: number
    accent: string
  }> = [
    { id: 'all', label: 'All Moments', icon: Layers, count: counts.all, accent: 'text-indigo-500' },
    {
      id: 'upcoming',
      label: 'Upcoming (Future)',
      icon: CalendarClock,
      count: counts.upcoming,
      accent: 'text-emerald-500',
    },
    {
      id: 'past',
      label: 'Elapsed (Past)',
      icon: History,
      count: counts.past,
      accent: 'text-amber-500',
    },
    { id: 'today', label: 'Today', icon: Sun, count: counts.today, accent: 'text-sky-500' },
    { id: 'pinned', label: 'Pinned', icon: Pin, count: counts.pinned, accent: 'text-pink-500' },
    {
      id: 'media',
      label: 'Videos & Links',
      icon: PlaySquare,
      count: counts.media,
      accent: 'text-rose-500',
    },
  ]

  const content = (
    <div className="flex h-full flex-col">
      {/* Brand header */}
      <div className="flex items-center justify-between px-4 pt-5 pb-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-600 text-white shadow-md shadow-indigo-500/25">
            <Clock className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold leading-none tracking-tight text-slate-900 dark:text-white">
              Days
            </h1>
            <p className="mt-0.5 text-[10px] font-semibold tracking-wider text-slate-500 uppercase dark:text-slate-400">
              Live Time Studio
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-200/70 lg:hidden dark:text-slate-400 dark:hover:bg-white/10"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Scrollable nav */}
      <div className="flex-1 space-y-6 overflow-y-auto px-3 pb-4">
        {/* Smart Views */}
        <div>
          <p className="mb-1.5 px-2.5 text-[10px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
            Smart Views
          </p>
          <nav className="space-y-0.5">
            {smartItems.map((item) => {
              const Icon = item.icon
              const active = selectedFolderId === null && selectedSmart === item.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectFolder(null)
                    onSelectSmart(item.id)
                    onCloseMobile()
                  }}
                  className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-sm font-medium transition ${
                    active
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25 dark:bg-white/15 dark:text-white dark:ring-1 dark:ring-white/20'
                      : 'text-slate-700 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/8'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-white' : item.accent}`} />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span
                    className={`font-mono-num rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-900/6 text-slate-500 dark:bg-white/8 dark:text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                </button>
              )
            })}
          </nav>
        </div>

        {/* Folders */}
        <div>
          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
              Folders
            </p>
            <button
              type="button"
              onClick={onCreateFolder}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-1.5 py-0.5 text-[11px] font-semibold text-indigo-600 transition hover:bg-indigo-500/10 dark:text-indigo-300 dark:hover:bg-indigo-400/15"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              New
            </button>
          </div>
          <nav className="space-y-0.5">
            {folders.map((folder) => {
              const active = selectedFolderId === folder.id
              const count = moments.filter((m) => m.folderId === folder.id).length
              return (
                <div
                  key={folder.id}
                  className={`group flex items-center justify-between rounded-xl px-2.5 py-2 transition ${
                    active
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/25 dark:bg-white/15 dark:text-white dark:ring-1 dark:ring-white/20'
                      : 'text-slate-700 hover:bg-slate-900/5 dark:text-slate-300 dark:hover:bg-white/8'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectFolder(folder.id)
                      onCloseMobile()
                    }}
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left text-sm font-medium"
                  >
                    <span
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-sm"
                      style={{
                        backgroundColor: active ? 'rgba(255,255,255,0.22)' : `${folder.color}26`,
                      }}
                    >
                      {folder.emoji}
                    </span>
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <div className="flex items-center gap-0.5">
                    <div className="hidden items-center gap-0.5 group-hover:flex">
                      <button
                        type="button"
                        onClick={() => onEditFolder(folder)}
                        className={`cursor-pointer rounded-md p-1 transition ${
                          active
                            ? 'text-white/80 hover:bg-white/20 hover:text-white'
                            : 'text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-white/15 dark:hover:text-white'
                        }`}
                        title="Edit folder"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteFolder(folder)}
                        className={`cursor-pointer rounded-md p-1 transition ${
                          active
                            ? 'text-white/80 hover:bg-rose-500/50 hover:text-white'
                            : 'text-slate-400 hover:bg-rose-500/15 hover:text-rose-500'
                        }`}
                        title="Delete folder"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                    <span
                      className={`font-mono-num rounded-md px-1.5 py-0.5 text-[11px] font-semibold group-hover:hidden ${
                        active
                          ? 'bg-white/20 text-white'
                          : 'bg-slate-900/6 text-slate-500 dark:bg-white/8 dark:text-slate-400'
                      }`}
                    >
                      {count}
                    </span>
                  </div>
                </div>
              )
            })}

            {uncategorizedCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSelectFolder('__none__')
                  onCloseMobile()
                }}
                className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-sm font-medium transition ${
                  selectedFolderId === '__none__'
                    ? 'bg-indigo-600 text-white shadow-md dark:bg-white/15 dark:text-white'
                    : 'text-slate-600 hover:bg-slate-900/5 dark:text-slate-400 dark:hover:bg-white/8'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <FolderIcon className="h-4 w-4 shrink-0 opacity-70" />
                  <span className="truncate">Unfiled</span>
                </span>
                <span className="font-mono-num rounded-md bg-slate-900/6 px-1.5 py-0.5 text-[11px] font-semibold dark:bg-white/8">
                  {uncategorizedCount}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onCreateFolder}
              className="mt-1 flex w-full cursor-pointer items-center gap-2 rounded-xl border border-dashed border-slate-300/90 px-2.5 py-2 text-xs font-semibold text-slate-500 transition hover:border-indigo-400 hover:text-indigo-600 dark:border-white/15 dark:text-slate-400 dark:hover:border-indigo-400/60 dark:hover:text-indigo-300"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              Create New Folder
            </button>
          </nav>
        </div>
      </div>

      {/* Bottom status pill */}
      <div className="border-t border-slate-200/70 p-3 dark:border-white/10">
        <button
          type="button"
          onClick={onOpenSettings}
          className="flex w-full cursor-pointer items-center gap-2.5 rounded-2xl bg-slate-900/5 px-3 py-2.5 text-left transition hover:bg-slate-900/10 dark:bg-white/6 dark:hover:bg-white/10"
        >
          <Sparkles
            className={`h-4 w-4 shrink-0 ${
              isFirebaseReady ? 'text-emerald-500' : 'text-sky-500'
            }`}
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-slate-800 dark:text-white">
              {isFirebaseReady ? 'Firebase Connected' : 'Local-First Storage'}
            </p>
            <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
              {isFirebaseReady ? 'Google & Email Auth live' : 'Click to connect Gmail cloud'}
            </p>
          </div>
        </button>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop persistent glass sidebar */}
      <aside className="glass-panel hidden h-[calc(100vh-2rem)] w-64 shrink-0 flex-col rounded-3xl lg:sticky lg:top-4 lg:flex">
        {content}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 flex bg-black/50 backdrop-blur-xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile()
          }}
        >
          <aside className="glass-panel-strong h-full w-72 max-w-[82vw] rounded-r-3xl">
            {content}
          </aside>
        </div>
      )}
    </>
  )
}
