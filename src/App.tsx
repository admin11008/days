import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { AlertCircle, Bell, CalendarClock, Clock, History, Plus, Sparkles, X } from 'lucide-react'
import { AuthProvider, useAuth } from './contexts/AuthContext'
import { ThemeProvider } from './contexts/ThemeContext'
import { useNow } from './hooks/useNow'
import { useMoments } from './hooks/useMoments'
import { useNotifications } from './hooks/useNotifications'
import { getEffectiveTargetDate, isSameLocalDay } from './lib/timeUtils'
import { FOLDER_COLORS, FOLDER_EMOJIS } from './lib/seedData'
import type {
  Folder,
  MediaFilter,
  MomentItem,
  SmartFilter,
  SortOption,
  ViewMode,
} from './types'
import { WallpaperLayer } from './components/WallpaperLayer'
import { AuthModal } from './components/AuthModal'
import { Sidebar } from './components/Sidebar'
import { TopBar } from './components/TopBar'
import { FilterToolbar } from './components/FilterToolbar'
import { MomentCardGrid } from './components/MomentCardGrid'
import { MomentCardFeed } from './components/MomentCardFeed'
import { MomentRowList } from './components/MomentRowList'
import { MomentTable } from './components/MomentTable'
import { MomentTimeline } from './components/MomentTimeline'
import { MomentCalendar } from './components/MomentCalendar'
import { MomentEditorModal } from './components/MomentEditorModal'
import { MomentDetailModal } from './components/MomentDetailModal'
import { FolderModal } from './components/FolderModal'
import { WallpaperDrawer } from './components/WallpaperDrawer'
import { DateCalculatorModal } from './components/DateCalculatorModal'
import { SettingsModal } from './components/SettingsModal'
import { MobileNav } from './components/MobileNav'
import { AppUpdateBanner, InstallPopup } from './components/InstallPrompt'
import { IntroSplash } from './components/IntroSplash'
import { SecurityWatermark } from './components/SecurityWatermark'

function Dashboard({ onReplayIntro }: { onReplayIntro: () => void }) {
  const { user, loading } = useAuth()
  const now = useNow()
  const useCloudSync = Boolean(user && !user.isLocalDemo && user.provider !== 'guest')
  const store = useMoments(user?.uid ?? null, useCloudSync)

  // Navigation, filter, sort, view state
  const [selectedSmart, setSelectedSmart] = useState<SmartFilter>('all')
  const [selectedFolderId, setSelectedFolderId] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>('all')
  const [sort, setSort] = useState<SortOption>('closest')
  const [viewMode, setViewMode] = useState<ViewMode>('timeline')
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)

  // Modals / Drawers
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingMoment, setEditingMoment] = useState<MomentItem | null>(null)
  const [presetFromCalc, setPresetFromCalc] = useState<{ iso: string; title: string } | null>(null)
  const [detailMomentId, setDetailMomentId] = useState<string | null>(null)
  const [folderModalOpen, setFolderModalOpen] = useState(false)
  const [editingFolder, setEditingFolder] = useState<Folder | null>(null)
  const [wallpaperOpen, setWallpaperOpen] = useState(false)
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)
  const [watermarkEnabled, setWatermarkEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('day_privacy_watermark_v1') === 'true'
    } catch {
      return false
    }
  })

  const handleToggleWatermark = useCallback((enabled: boolean) => {
    setWatermarkEnabled(enabled)
    try {
      localStorage.setItem('day_privacy_watermark_v1', enabled ? 'true' : 'false')
    } catch {
      // ignore storage errors
    }
  }, [])

  // Home-screen app shortcuts: /?action=new, /?view=calendar, and /?moment=<id> (from notification tap)
  useEffect(() => {
    if (!user) return
    const params = new URLSearchParams(window.location.search)
    if (params.get('view') === 'calendar') setViewMode('calendar')
    if (params.get('action') === 'new') setEditorOpen(true)
    const openId = params.get('moment')
    if (openId) setDetailMomentId(openId)
    if (params.has('view') || params.has('action') || params.has('moment')) {
      window.history.replaceState(null, '', window.location.pathname)
    }
  }, [user])

  const notifications = useNotifications(user, store.moments, (id) => {
    setDetailMomentId(id)
  })

  const folderMap = useMemo(
    () => new Map(store.folders.map((f) => [f.id, f])),
    [store.folders],
  )

  const detailMoment = useMemo(
    () => (detailMomentId ? store.moments.find((m) => m.id === detailMomentId) ?? null : null),
    [detailMomentId, store.moments],
  )

  // Quick summary KPI counts
  const upcomingCount = useMemo(
    () =>
      store.moments.filter(
        (m) => new Date(getEffectiveTargetDate(m.targetDate, now, m.repeat)).getTime() >= now,
      ).length,
    [store.moments, now],
  )
  const pastCount = useMemo(
    () =>
      store.moments.filter(
        (m) => new Date(getEffectiveTargetDate(m.targetDate, now, m.repeat)).getTime() < now,
      ).length,
    [store.moments, now],
  )

  // Filtered + Sorted moments
  const visibleMoments = useMemo(() => {
    const q = search.trim().toLowerCase()

    const filtered = store.moments.filter((m) => {
      // Folder filter takes priority when selected
      if (selectedFolderId === '__none__' && m.folderId !== null) return false
      if (selectedFolderId && selectedFolderId !== '__none__' && m.folderId !== selectedFolderId) {
        return false
      }

      // Smart filter (when no folder selected)
      if (!selectedFolderId) {
        const eff = getEffectiveTargetDate(m.targetDate, now, m.repeat)
        const ms = new Date(eff).getTime()
        if (selectedSmart === 'upcoming' && ms < now) return false
        if (selectedSmart === 'past' && ms >= now) return false
        if (selectedSmart === 'today' && !isSameLocalDay(eff, now)) return false
        if (selectedSmart === 'pinned' && !m.pinned) return false
        if (selectedSmart === 'media' && m.media.length === 0 && m.links.length === 0) return false
      }

      // Media filter chip
      if (mediaFilter === 'photos' && !m.media.some((x) => x.kind === 'image')) return false
      if (mediaFilter === 'videos' && !m.media.some((x) => x.kind === 'video')) return false
      if (mediaFilter === 'youtube' && !m.links.some((l) => l.platform === 'youtube' || l.platform === 'vimeo')) {
        return false
      }
      if (mediaFilter === 'links' && !m.links.some((l) => l.platform === 'link')) return false

      // Search
      if (q) {
        const folderName = (m.folderId && folderMap.get(m.folderId)?.name.toLowerCase()) || ''
        const linkText = m.links.map((l) => `${l.title} ${l.url}`).join(' ').toLowerCase()
        const tagText = m.tags.join(' ').toLowerCase()
        const hay = `${m.title} ${m.details} ${folderName} ${linkText} ${tagText}`.toLowerCase()
        if (!hay.includes(q)) return false
      }

      return true
    })

    // Sort (always keep pinned first!)
    filtered.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      const ta = new Date(getEffectiveTargetDate(a.targetDate, now, a.repeat)).getTime()
      const tb = new Date(getEffectiveTargetDate(b.targetDate, now, b.repeat)).getTime()
      switch (sort) {
        case 'closest':
          return Math.abs(ta - now) - Math.abs(tb - now)
        case 'soonest-future': {
          const af = ta >= now
          const bf = tb >= now
          if (af !== bf) return af ? -1 : 1
          return af ? ta - tb : tb - ta
        }
        case 'recent-past': {
          const ap = ta < now
          const bp = tb < now
          if (ap !== bp) return ap ? -1 : 1
          return ap ? tb - ta : ta - tb
        }
        case 'most-days':
          return Math.abs(tb - now) - Math.abs(ta - now)
        case 'title-asc':
          return a.title.localeCompare(b.title)
        case 'title-desc':
          return b.title.localeCompare(a.title)
        case 'updated-desc':
          return b.updatedAt - a.updatedAt
        case 'created-desc':
          return b.createdAt - a.createdAt
      }
    })

    return filtered
  }, [store.moments, selectedFolderId, selectedSmart, mediaFilter, search, sort, now, folderMap])

  // Section header label
  const headerInfo = useMemo(() => {
    if (selectedFolderId === '__none__') {
      return { title: 'Unfiled Moments', subtitle: 'Moments not placed in a folder yet' }
    }
    if (selectedFolderId) {
      const f = folderMap.get(selectedFolderId)
      return {
        title: f ? `${f.emoji} ${f.name}` : 'Folder',
        subtitle: 'Custom folder collection',
      }
    }
    const labels: Record<SmartFilter, { title: string; subtitle: string }> = {
      all: { title: 'All Moments', subtitle: 'Every live countdown & memory in one place' },
      upcoming: { title: 'Upcoming Countdowns', subtitle: 'Days, hours, minutes & seconds remaining' },
      past: { title: 'Elapsed Memories', subtitle: 'Time passed since your past dates' },
      today: { title: 'Today', subtitle: 'Moments happening on today’s date' },
      pinned: { title: 'Pinned Moments', subtitle: 'Your favorite highlighted dates' },
      media: { title: 'Videos, Photos & Links', subtitle: 'YouTube-style embeds & rich memories' },
    }
    return labels[selectedSmart]
  }, [selectedFolderId, selectedSmart, folderMap])

  const handleSaveMoment = (
    data: Omit<MomentItem, 'id' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (existingId) {
      store.updateMoment(existingId, data)
    } else {
      store.addMoment(data)
    }
  }

  const handleDeleteMoment = (m: MomentItem) => {
    if (window.confirm(`Delete "${m.title}"? This will also remove any uploaded files inside it.`)) {
      store.deleteMoment(m.id)
      if (detailMomentId === m.id) setDetailMomentId(null)
    }
  }

  const handleDeleteFolder = (f: Folder) => {
    if (
      window.confirm(
        `Delete folder "${f.name}"? Moments inside will stay safe under Unfiled.`,
      )
    ) {
      store.deleteFolder(f.id)
      if (selectedFolderId === f.id) setSelectedFolderId(null)
    }
  }

  const handleQuickCreateFolder = (name: string): Folder => {
    const emoji = FOLDER_EMOJIS[store.folders.length % FOLDER_EMOJIS.length]
    const color = FOLDER_COLORS[store.folders.length % FOLDER_COLORS.length]
    return store.addFolder({ name, emoji, color })
  }

  // Loading state
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <WallpaperLayer />
        <div className="glass-panel flex items-center gap-3 rounded-2xl px-6 py-4 text-sm font-bold text-slate-900 dark:text-white">
          <Clock className="h-5 w-5 animate-spin text-indigo-500" />
          Loading Day...
        </div>
      </div>
    )
  }

  // Sign-in gate when logged out
  if (!user) {
    return (
      <>
        <WallpaperLayer />
        <AuthModal fullScreen />
      </>
    )
  }

  return (
    <>
      <WallpaperLayer />
      <SecurityWatermark email={user.email} enabled={watermarkEnabled} />

      <div className="safe-top mx-auto flex min-h-[100dvh] max-w-[1600px] gap-4 overflow-x-clip p-3 sm:p-4 lg:gap-5">
        <Sidebar
          moments={store.moments}
          folders={store.folders}
          now={now}
          selectedSmart={selectedSmart}
          selectedFolderId={selectedFolderId}
          onSelectSmart={setSelectedSmart}
          onSelectFolder={setSelectedFolderId}
          onCreateFolder={() => {
            setEditingFolder(null)
            setFolderModalOpen(true)
          }}
          onEditFolder={(f) => {
            setEditingFolder(f)
            setFolderModalOpen(true)
          }}
          onDeleteFolder={handleDeleteFolder}
          mobileOpen={mobileSidebarOpen}
          onCloseMobile={() => setMobileSidebarOpen(false)}
          onReplayIntro={onReplayIntro}
        />

        {/* Main workspace column */}
        <main className="flex min-w-0 flex-1 flex-col gap-4 pb-36 sm:gap-5 lg:pb-12">
          <TopBar
            search={search}
            onSearchChange={setSearch}
            onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
            onNewMoment={() => {
              setEditingMoment(null)
              setPresetFromCalc(null)
              setEditorOpen(true)
            }}
            onOpenCalendar={() => setViewMode('calendar')}
            onOpenCalculator={() => setCalculatorOpen(true)}
            onOpenWallpapers={() => setWallpaperOpen(true)}
            onOpenSettings={() => setSettingsOpen(true)}
            onOpenAuth={() => setAuthModalOpen(true)}
            notificationsActive={
              notifications.permission === 'granted' && notifications.prefs.enabled
            }
          />

          {/* Surface real sync errors if any occur */}
          {store.syncError && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-500/35 bg-rose-500/12 px-4 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-200">
              <span className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                {store.syncError}
              </span>
              <button
                type="button"
                onClick={store.dismissSyncError}
                className="cursor-pointer rounded-lg p-1 hover:bg-rose-500/20"
                aria-label="Dismiss sync error"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Compact live stats ribbon (hidden on mobile in Calendar view so the calendar shows immediately) */}
          <div
            className={`${
              viewMode === 'calendar' ? 'hidden lg:grid' : 'grid'
            } grid-cols-3 gap-2.5 sm:gap-4`}
          >
            <div className="glass-panel flex items-center gap-3 rounded-2xl p-3 sm:p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-600 dark:text-indigo-300">
                <Sparkles className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="font-mono-num text-lg font-extrabold leading-none text-slate-900 sm:text-2xl dark:text-white">
                  {store.moments.length}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Total Moments
                </p>
              </div>
            </div>
            <div className="glass-panel flex items-center gap-3 rounded-2xl p-3 sm:p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-300">
                <CalendarClock className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="font-mono-num text-lg font-extrabold leading-none text-slate-900 sm:text-2xl dark:text-white">
                  {upcomingCount}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Upcoming (Future)
                </p>
              </div>
            </div>
            <div className="glass-panel flex items-center gap-3 rounded-2xl p-3 sm:p-4">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
                <History className="h-4.5 w-4.5" />
              </div>
              <div className="min-w-0">
                <p className="font-mono-num text-lg font-extrabold leading-none text-slate-900 sm:text-2xl dark:text-white">
                  {pastCount}
                </p>
                <p className="mt-0.5 truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  Elapsed (Past)
                </p>
              </div>
            </div>
          </div>

          <FilterToolbar
            title={headerInfo.title}
            subtitle={headerInfo.subtitle}
            count={visibleMoments.length}
            mediaFilter={mediaFilter}
            onMediaFilterChange={setMediaFilter}
            sort={sort}
            onSortChange={setSort}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
          />

          {/* Moments Content Area */}
          {viewMode === 'calendar' ? (
            <motion.div
              key="calendar"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
            >
              <MomentCalendar
                moments={visibleMoments}
                folders={store.folders}
                now={now}
                onOpen={(item) => setDetailMomentId(item.id)}
                onCreateOnDate={(iso) => {
                  setEditingMoment(null)
                  setPresetFromCalc({ iso, title: '' })
                  setEditorOpen(true)
                }}
              />
            </motion.div>
          ) : visibleMoments.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className="glass-panel flex flex-col items-center justify-center rounded-3xl px-6 py-16 text-center"
            >
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-400/25 via-sky-400/25 to-indigo-500/25 text-indigo-500 dark:text-indigo-300">
                <Clock className="h-8 w-8" />
              </div>
              <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                No moments match this view
              </h3>
              <p className="mt-1 max-w-sm text-sm text-slate-600 dark:text-slate-300">
                Try clearing filters or create a brand new countdown / memory with photos, videos, or YouTube embeds.
              </p>
              <button
                type="button"
                onClick={() => {
                  setEditingMoment(null)
                  setPresetFromCalc(null)
                  setEditorOpen(true)
                }}
                className="mt-5 inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-600 px-5 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25"
              >
                <Plus className="h-4 w-4" />
                Create First Moment
              </button>
            </motion.div>
          ) : (
            <AnimatePresence mode="wait">
              {viewMode === 'grid' && (
                <motion.div
                  key="grid"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3"
                >
                  {visibleMoments.map((m) => (
                    <MomentCardGrid
                      key={m.id}
                      moment={m}
                      folder={m.folderId ? folderMap.get(m.folderId) : undefined}
                      now={now}
                      onOpen={(item) => setDetailMomentId(item.id)}
                      onEdit={(item) => {
                        setEditingMoment(item)
                        setEditorOpen(true)
                      }}
                      onDelete={handleDeleteMoment}
                      onTogglePin={store.togglePin}
                    />
                  ))}
                </motion.div>
              )}

              {viewMode === 'feed' && (
                <motion.div
                  key="feed"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3"
                >
                  {visibleMoments.map((m) => (
                    <MomentCardFeed
                      key={m.id}
                      moment={m}
                      folder={m.folderId ? folderMap.get(m.folderId) : undefined}
                      now={now}
                      onOpen={(item) => setDetailMomentId(item.id)}
                      onEdit={(item) => {
                        setEditingMoment(item)
                        setEditorOpen(true)
                      }}
                      onDelete={handleDeleteMoment}
                      onTogglePin={store.togglePin}
                    />
                  ))}
                </motion.div>
              )}

              {viewMode === 'list' && (
                <motion.div
                  key="list"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="space-y-3"
                >
                  {visibleMoments.map((m) => (
                    <MomentRowList
                      key={m.id}
                      moment={m}
                      folder={m.folderId ? folderMap.get(m.folderId) : undefined}
                      now={now}
                      onOpen={(item) => setDetailMomentId(item.id)}
                      onEdit={(item) => {
                        setEditingMoment(item)
                        setEditorOpen(true)
                      }}
                      onDelete={handleDeleteMoment}
                      onTogglePin={store.togglePin}
                    />
                  ))}
                </motion.div>
              )}

              {viewMode === 'table' && (
                <motion.div
                  key="table"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <MomentTable
                    moments={visibleMoments}
                    folders={store.folders}
                    now={now}
                    onOpen={(item) => setDetailMomentId(item.id)}
                    onEdit={(item) => {
                      setEditingMoment(item)
                      setEditorOpen(true)
                    }}
                    onDelete={handleDeleteMoment}
                    onTogglePin={store.togglePin}
                  />
                </motion.div>
              )}

              {viewMode === 'timeline' && (
                <motion.div
                  key="timeline"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                >
                  <MomentTimeline
                    moments={visibleMoments}
                    folders={store.folders}
                    now={now}
                    onOpen={(item) => setDetailMomentId(item.id)}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </main>
      </div>

      {/* Phone & tablet app-style bottom tab bar */}
      <MobileNav
        viewMode={viewMode}
        onHome={() => {
          setSelectedFolderId(null)
          setSelectedSmart('all')
          if (viewMode === 'calendar') setViewMode('timeline')
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
        onCalendar={() => {
          setViewMode('calendar')
          window.scrollTo({ top: 0, behavior: 'smooth' })
        }}
        onNew={() => {
          setEditingMoment(null)
          setPresetFromCalc(null)
          setEditorOpen(true)
        }}
        onCalculator={() => setCalculatorOpen(true)}
        onMenu={() => setMobileSidebarOpen(true)}
      />

      {/* Modals & Drawers */}
      <AnimatePresence>
        {editorOpen && (
          <MomentEditorModal
            initial={editingMoment}
            defaultFolderId={selectedFolderId}
            presetTargetDate={presetFromCalc?.iso}
            presetTitle={presetFromCalc?.title}
            defaultReminderMinutes={notifications.prefs.defaultReminders}
            folders={store.folders}
            now={now}
            onSave={handleSaveMoment}
            onQuickCreateFolder={handleQuickCreateFolder}
            onClose={() => {
              setEditorOpen(false)
              setEditingMoment(null)
              setPresetFromCalc(null)
            }}
          />
        )}

        {detailMoment && (
          <MomentDetailModal
            moment={detailMoment}
            folders={store.folders}
            now={now}
            onClose={() => setDetailMomentId(null)}
            onEdit={(m) => {
              setEditingMoment(m)
              setEditorOpen(true)
            }}
            onDelete={handleDeleteMoment}
            onDuplicate={store.duplicateMoment}
            onTogglePin={store.togglePin}
            onMoveFolder={store.moveMomentToFolder}
          />
        )}

        {folderModalOpen && (
          <FolderModal
            initial={editingFolder}
            onSave={(data, id) => {
              if (id) store.updateFolder(id, data)
              else store.addFolder(data)
            }}
            onClose={() => {
              setFolderModalOpen(false)
              setEditingFolder(null)
            }}
          />
        )}

        {wallpaperOpen && <WallpaperDrawer onClose={() => setWallpaperOpen(false)} />}

        {calculatorOpen && (
          <DateCalculatorModal
            now={now}
            onSaveAsMoment={(iso, title) => {
              setEditingMoment(null)
              setPresetFromCalc({ iso, title })
              setEditorOpen(true)
            }}
            onClose={() => setCalculatorOpen(false)}
          />
        )}

        {settingsOpen && (
          <SettingsModal
            syncStatus={store.syncStatus}
            syncError={store.syncError}
            lastSyncedAt={store.lastSyncedAt}
            notificationPermission={notifications.permission}
            notificationPrefs={notifications.prefs}
            pushSubscribed={notifications.pushSubscribed}
            pushWorkerConfigured={notifications.pushWorkerConfigured}
            pushSyncState={notifications.pushSyncState}
            upcomingReminderCount={notifications.upcomingJobs.length}
            onUpdateNotificationPrefs={notifications.updatePrefs}
            onEnableNotifications={notifications.enableNotifications}
            onDisableNotifications={notifications.disableNotifications}
            onSendTestNotification={notifications.sendTestNotification}
            onForceSync={store.forceSyncNow}
            onExportJson={store.exportJson}
            onImportJson={store.importJson}
            onResetSamples={store.resetToSamples}
            watermarkEnabled={watermarkEnabled}
            onToggleWatermark={handleToggleWatermark}
            onClose={() => setSettingsOpen(false)}
          />
        )}

        {/* In-app Reminder Alert Banner (with Open & Snooze 10m) */}
        {notifications.toast && (
          <motion.div
            initial={{ opacity: 0, y: -24, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.96 }}
            className="fixed top-4 right-3 left-3 z-[95] mx-auto flex max-w-md flex-col gap-3 rounded-3xl border border-violet-400/40 bg-slate-950/92 p-4 text-white shadow-2xl backdrop-blur-xl sm:left-auto sm:right-5"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-violet-500 to-indigo-600 shadow">
                <Bell className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold tracking-widest text-violet-300 uppercase">
                  Reminder
                </p>
                <p className="truncate text-sm font-extrabold">{notifications.toast.title}</p>
                <p className="mt-0.5 text-xs text-slate-300">{notifications.toast.body}</p>
              </div>
              <button
                type="button"
                onClick={notifications.dismissToast}
                className="cursor-pointer rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white"
                aria-label="Dismiss reminder"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex gap-2">
              {notifications.toast.momentId && (
                <button
                  type="button"
                  onClick={() => {
                    if (notifications.toast?.momentId) {
                      setDetailMomentId(notifications.toast.momentId)
                    }
                    notifications.dismissToast()
                  }}
                  className="flex-1 cursor-pointer rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white transition hover:bg-indigo-500"
                >
                  Open
                </button>
              )}
              <button
                type="button"
                onClick={() => notifications.toast && notifications.snoozeToast(notifications.toast, 10)}
                className="flex-1 cursor-pointer rounded-xl bg-white/12 px-3 py-2 text-xs font-bold text-white transition hover:bg-white/20"
              >
                Snooze 10m
              </button>
            </div>
          </motion.div>
        )}

        {authModalOpen && <AuthModal onClose={() => setAuthModalOpen(false)} />}
      </AnimatePresence>
    </>
  )
}

export default function App() {
  const [showIntro, setShowIntro] = useState(true)
  const [introReplayKey, setIntroReplayKey] = useState(0)
  const hiddenAtRef = useRef<number | null>(null)

  const handleIntroFinish = useCallback(() => setShowIntro(false), [])
  const handleReplayIntro = useCallback(() => {
    setIntroReplayKey((k) => k + 1)
    setShowIntro(true)
  }, [])

  // Replay cinematic intro every time the app is opened or resumed from background
  useEffect(() => {
    const win = window as { __daySuppressIntroUntil?: number }
    const isSuppressed = () => Date.now() < (win.__daySuppressIntroUntil ?? 0)

    const onFileInputClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null
      if (target instanceof HTMLInputElement && target.type === 'file') {
        win.__daySuppressIntroUntil = Date.now() + 45_000
      } else if (target?.closest?.('label')?.querySelector('input[type="file"]')) {
        win.__daySuppressIntroUntil = Date.now() + 45_000
      }
    }

    const onFileInputChangeOrCancel = (e: Event) => {
      const target = e.target as HTMLElement | null
      if (target instanceof HTMLInputElement && target.type === 'file') {
        win.__daySuppressIntroUntil = Date.now() + 1_200
      }
    }

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenAtRef.current = Date.now()
        return
      }
      const hiddenAt = hiddenAtRef.current
      hiddenAtRef.current = null
      if (hiddenAt !== null && Date.now() - hiddenAt >= 1_500 && !isSuppressed()) {
        handleReplayIntro()
      }
    }

    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted && !isSuppressed()) {
        handleReplayIntro()
      }
    }

    document.addEventListener('click', onFileInputClick, true)
    document.addEventListener('change', onFileInputChangeOrCancel, true)
    document.addEventListener('cancel', onFileInputChangeOrCancel, true)
    document.addEventListener('visibilitychange', onVisibilityChange)
    window.addEventListener('pageshow', onPageShow)

    return () => {
      document.removeEventListener('click', onFileInputClick, true)
      document.removeEventListener('change', onFileInputChangeOrCancel, true)
      document.removeEventListener('cancel', onFileInputChangeOrCancel, true)
      document.removeEventListener('visibilitychange', onVisibilityChange)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [handleReplayIntro])

  return (
    <ThemeProvider>
      <AuthProvider>
        <Dashboard onReplayIntro={handleReplayIntro} />
        <InstallPopup />
        <AppUpdateBanner />
        <IntroSplash
          visible={showIntro}
          replayKey={introReplayKey}
          onFinish={handleIntroFinish}
        />
      </AuthProvider>
    </ThemeProvider>
  )
}
