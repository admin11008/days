import {
  ArrowUpDown,
  CalendarDays,
  GitCommitHorizontal,
  LayoutGrid,
  List,
  PlaySquare,
  Table2,
} from 'lucide-react'
import type { MediaFilter, SortOption, ViewMode } from '../types'

interface FilterToolbarProps {
  title: string
  subtitle: string
  count: number
  mediaFilter: MediaFilter
  onMediaFilterChange: (val: MediaFilter) => void
  sort: SortOption
  onSortChange: (val: SortOption) => void
  viewMode: ViewMode
  onViewModeChange: (val: ViewMode) => void
}

const VIEW_MODES: Array<{ id: ViewMode; label: string; icon: typeof LayoutGrid }> = [
  { id: 'grid', label: 'Grid', icon: LayoutGrid },
  { id: 'feed', label: 'Video Feed', icon: PlaySquare },
  { id: 'list', label: 'List', icon: List },
  { id: 'table', label: 'Table', icon: Table2 },
  { id: 'timeline', label: 'Timeline', icon: GitCommitHorizontal },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
]

const MEDIA_FILTERS: Array<{ id: MediaFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'photos', label: 'Photos' },
  { id: 'videos', label: 'Videos' },
  { id: 'youtube', label: 'YouTube' },
  { id: 'links', label: 'Links' },
]

const SORT_OPTIONS: Array<{ id: SortOption; label: string }> = [
  { id: 'closest', label: 'Closest Date' },
  { id: 'soonest-future', label: 'Soonest Future' },
  { id: 'recent-past', label: 'Most Recent Past' },
  { id: 'most-days', label: 'Most Days Away/Ago' },
  { id: 'title-asc', label: 'Title (A → Z)' },
  { id: 'title-desc', label: 'Title (Z → A)' },
  { id: 'updated-desc', label: 'Recently Updated' },
  { id: 'created-desc', label: 'Newest Created' },
]

export function FilterToolbar({
  title,
  subtitle,
  count,
  mediaFilter,
  onMediaFilterChange,
  sort,
  onSortChange,
  viewMode,
  onViewModeChange,
}: FilterToolbarProps) {
  return (
    <div className="space-y-3">
      {/* Header row */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl dark:text-white">
            {title}
          </h2>
          <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-300">
            {subtitle} • <span className="font-mono-num font-semibold">{count}</span>{' '}
            {count === 1 ? 'moment' : 'moments'}
          </p>
        </div>

        {/* View mode switcher */}
        <div
          className="glass-panel flex max-w-full items-center gap-0.5 overflow-x-auto rounded-2xl p-1"
          style={{ touchAction: 'pan-x pan-y', WebkitOverflowScrolling: 'touch' }}
        >
          {VIEW_MODES.map((vm) => {
            const Icon = vm.icon
            const active = viewMode === vm.id
            return (
              <button
                key={vm.id}
                type="button"
                onClick={() => onViewModeChange(vm.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? 'bg-indigo-600 text-white shadow-sm dark:bg-white/20 dark:text-white'
                    : 'text-slate-600 hover:bg-slate-900/5 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-white/10 dark:hover:text-white'
                }`}
                title={`${vm.label} View`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span className="hidden md:inline">{vm.label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Filters & Sort bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {MEDIA_FILTERS.map((mf) => {
            const active = mediaFilter === mf.id
            return (
              <button
                key={mf.id}
                type="button"
                onClick={() => onMediaFilterChange(mf.id)}
                className={`cursor-pointer rounded-full px-3 py-1 text-xs font-semibold transition ${
                  active
                    ? 'bg-slate-900 text-white shadow dark:bg-white dark:text-slate-900'
                    : 'glass-panel text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {mf.label}
              </button>
            )
          })}
        </div>

        <div className="glass-panel inline-flex items-center gap-2 rounded-xl px-3 py-1.5">
          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
          <select
            value={sort}
            onChange={(e) => onSortChange(e.target.value as SortOption)}
            className="cursor-pointer bg-transparent text-xs font-semibold text-slate-800 outline-none dark:text-slate-100"
            aria-label="Sort moments"
          >
            {SORT_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>
    </div>
  )
}
