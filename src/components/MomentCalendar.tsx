import { useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Calendar as CalendarIcon,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Sparkles,
} from 'lucide-react'
import type { Folder, MomentItem } from '../types'
import {
  calculateTimeDiff,
  doesMomentOccurOnDay,
  formatReadableDate,
  getEffectiveTargetDate,
  pad2,
} from '../lib/timeUtils'
import { CountdownDisplay, RepeatBadge, StatusBadge } from './CountdownDisplay'

interface MomentCalendarProps {
  moments: MomentItem[]
  folders: Folder[]
  now: number
  onOpen: (moment: MomentItem) => void
  onCreateOnDate: (isoDate: string) => void
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function dateKey(y: number, m: number, d: number): string {
  return `${y}-${pad2(m + 1)}-${pad2(d)}`
}

export function MomentCalendar({
  moments,
  folders,
  now,
  onOpen,
  onCreateOnDate,
}: MomentCalendarProps) {
  const today = new Date(now)
  const [viewYear, setViewYear] = useState(today.getFullYear())
  const [viewMonth, setViewMonth] = useState(today.getMonth())
  const [selectedKey, setSelectedKey] = useState(
    dateKey(today.getFullYear(), today.getMonth(), today.getDate()),
  )
  const selectedPanelRef = useRef<HTMLDivElement>(null)

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders])

  const cells = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate()

    const list: Array<{ year: number; month: number; day: number; inMonth: boolean; key: string }> = []
    for (let i = firstDay - 1; i >= 0; i--) {
      const m = viewMonth === 0 ? 11 : viewMonth - 1
      const y = viewMonth === 0 ? viewYear - 1 : viewYear
      const d = prevMonthDays - i
      list.push({ year: y, month: m, day: d, inMonth: false, key: dateKey(y, m, d) })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      list.push({ year: viewYear, month: viewMonth, day: d, inMonth: true, key: dateKey(viewYear, viewMonth, d) })
    }
    while (list.length < 42) {
      const d = list.length - (firstDay + daysInMonth) + 1
      const m = viewMonth === 11 ? 0 : viewMonth + 1
      const y = viewMonth === 11 ? viewYear + 1 : viewYear
      list.push({ year: y, month: m, day: d, inMonth: false, key: dateKey(y, m, d) })
    }
    return list
  }, [viewYear, viewMonth])

  // Group moments by local YYYY-MM-DD (including projected occurrences for repeating moments)
  const byDay = useMemo(() => {
    const map = new Map<string, MomentItem[]>()
    for (const cell of cells) {
      for (const m of moments) {
        if (doesMomentOccurOnDay(m.targetDate, cell.year, cell.month, cell.day, m.repeat)) {
          const list = map.get(cell.key) || []
          list.push(m)
          map.set(cell.key, list)
        }
      }
    }
    return map
  }, [moments, cells])

  // 12-month tracker counts for the visible year
  const monthCounts = useMemo(() => {
    const counts = Array.from({ length: 12 }, () => ({ upcoming: 0, past: 0 }))
    for (const m of moments) {
      const eff = getEffectiveTargetDate(m.targetDate, now, m.repeat)
      const d = new Date(eff)
      if (Number.isNaN(d.getTime()) || d.getFullYear() !== viewYear) continue
      if (d.getTime() >= now) counts[d.getMonth()].upcoming += 1
      else counts[d.getMonth()].past += 1
    }
    return counts
  }, [moments, viewYear, now])

  const maxMonthTotal = Math.max(1, ...monthCounts.map((c) => c.upcoming + c.past))
  const currentMonthStats = monthCounts[viewMonth]

  const nextUpcoming = useMemo(() => {
    return moments
      .map((m) => ({ m, eff: getEffectiveTargetDate(m.targetDate, now, m.repeat) }))
      .filter((x) => new Date(x.eff).getTime() >= now)
      .sort((a, b) => new Date(a.eff).getTime() - new Date(b.eff).getTime())[0]
  }, [moments, now])

  const lastPast = useMemo(() => {
    return moments
      .map((m) => ({ m, eff: getEffectiveTargetDate(m.targetDate, now, m.repeat) }))
      .filter((x) => new Date(x.eff).getTime() < now)
      .sort((a, b) => new Date(b.eff).getTime() - new Date(a.eff).getTime())[0]
  }, [moments, now])

  const selectedMoments = byDay.get(selectedKey) || []
  const todayKey = dateKey(today.getFullYear(), today.getMonth(), today.getDate())

  const selectedDateObj = new Date(`${selectedKey}T09:00:00`)

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear((y) => y - 1)
    } else setViewMonth((m) => m - 1)
  }

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear((y) => y + 1)
    } else setViewMonth((m) => m + 1)
  }

  const jumpToToday = () => {
    setViewYear(today.getFullYear())
    setViewMonth(today.getMonth())
    setSelectedKey(todayKey)
  }

  return (
    <div className="flex flex-col gap-4">
      {/* Calendar Tracker Summary Strip (below calendar on mobile, top on desktop) */}
      <div className="order-2 grid grid-cols-1 gap-3 lg:grid-cols-3 xl:order-1">
        {/* Monthly count card */}
        <div className="glass-panel flex items-center justify-between rounded-2xl p-4">
          <div>
            <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
              {MONTHS[viewMonth]} {viewYear} Tracker
            </p>
            <p className="font-mono-num mt-1 text-2xl font-extrabold text-slate-900 dark:text-white">
              {currentMonthStats.upcoming + currentMonthStats.past}{' '}
              <span className="font-sans text-xs font-semibold text-slate-500 dark:text-slate-400">
                {currentMonthStats.upcoming + currentMonthStats.past === 1 ? 'moment' : 'moments'}
              </span>
            </p>
            <div className="mt-1.5 flex items-center gap-2 text-[11px] font-semibold">
              <span className="text-emerald-600 dark:text-emerald-300">
                {currentMonthStats.upcoming} upcoming
              </span>
              <span className="text-slate-400">•</span>
              <span className="text-amber-600 dark:text-amber-300">
                {currentMonthStats.past} elapsed
              </span>
            </div>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
            <CalendarIcon className="h-5 w-5" />
          </div>
        </div>

        {/* Next Upcoming live tracker */}
        <button
          type="button"
          onClick={() => nextUpcoming && onOpen(nextUpcoming.m)}
          className="glass-panel cursor-pointer rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-default"
          disabled={!nextUpcoming}
        >
          <p className="text-[10px] font-bold tracking-widest text-emerald-600 uppercase dark:text-emerald-300">
            Next Upcoming Milestone
          </p>
          {nextUpcoming ? (
            <>
              <p className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-white">
                {nextUpcoming.m.title}
              </p>
              <div className="mt-1">
                <CountdownDisplay targetDate={nextUpcoming.eff} now={now} variant="pill" />
              </div>
            </>
          ) : (
            <p className="mt-2 text-xs text-slate-400">No upcoming dates yet</p>
          )}
        </button>

        {/* Recent Past live tracker */}
        <button
          type="button"
          onClick={() => lastPast && onOpen(lastPast.m)}
          className="glass-panel cursor-pointer rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-xl disabled:cursor-default"
          disabled={!lastPast}
        >
          <p className="text-[10px] font-bold tracking-widest text-amber-600 uppercase dark:text-amber-300">
            Most Recent Elapsed
          </p>
          {lastPast ? (
            <>
              <p className="mt-1 truncate text-sm font-bold text-slate-900 dark:text-white">
                {lastPast.m.title}
              </p>
              <div className="mt-1">
                <CountdownDisplay targetDate={lastPast.eff} now={now} variant="pill" />
              </div>
            </>
          ) : (
            <p className="mt-2 text-xs text-slate-400">No past dates yet</p>
          )}
        </button>
      </div>

      {/* Year Activity Tracker Bar (12 Months) */}
      <div className="glass-panel order-3 rounded-2xl p-4 xl:order-2">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-indigo-500" />
            <p className="text-xs font-extrabold text-slate-900 dark:text-white">
              {viewYear} Yearly Tracker
            </p>
          </div>
          <div className="flex items-center gap-3 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400" /> Upcoming
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-amber-400" /> Elapsed
            </span>
          </div>
        </div>
        <div className="grid grid-cols-6 gap-2 sm:grid-cols-12">
          {SHORT_MONTHS.map((label, idx) => {
            const c = monthCounts[idx]
            const total = c.upcoming + c.past
            const heightPct = total > 0 ? Math.max(22, Math.round((total / maxMonthTotal) * 100)) : 8
            const active = idx === viewMonth
            return (
              <button
                key={label}
                type="button"
                onClick={() => setViewMonth(idx)}
                className={`flex cursor-pointer flex-col items-center gap-1.5 rounded-xl p-1.5 transition ${
                  active
                    ? 'bg-indigo-500/15 ring-1 ring-indigo-500/40'
                    : 'hover:bg-slate-900/5 dark:hover:bg-white/8'
                }`}
                title={`${MONTHS[idx]} ${viewYear}: ${total} moment(s)`}
              >
                <div className="flex h-10 w-full items-end justify-center gap-0.5">
                  {total === 0 ? (
                    <span className="h-1 w-4 rounded-full bg-slate-300/60 dark:bg-white/15" />
                  ) : (
                    <>
                      {c.past > 0 && (
                        <span
                          className="w-2 rounded-t-md bg-amber-400 transition-all"
                          style={{ height: `${heightPct}%` }}
                        />
                      )}
                      {c.upcoming > 0 && (
                        <span
                          className="w-2 rounded-t-md bg-emerald-400 transition-all"
                          style={{ height: `${heightPct}%` }}
                        />
                      )}
                    </>
                  )}
                </div>
                <span
                  className={`text-[10px] font-bold ${
                    active ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {label}
                </span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Split: Monthly Calendar Grid + Selected Day Panel (first on mobile) */}
      <div className="order-1 grid grid-cols-1 gap-4 xl:order-3 xl:grid-cols-[1.65fr_1fr]">
        {/* Monthly Calendar */}
        <div className="glass-panel min-w-0 rounded-3xl p-3 sm:p-5">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2 sm:mb-4">
            <div className="flex min-w-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onClick={prevMonth}
                className="cursor-pointer rounded-xl bg-slate-900/5 p-2 text-slate-700 hover:bg-slate-900/12 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/15"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <h3 className="min-w-[132px] truncate text-center text-base font-extrabold text-slate-900 sm:min-w-[155px] sm:text-lg dark:text-white">
                {MONTHS[viewMonth]} {viewYear}
              </h3>
              <button
                type="button"
                onClick={nextMonth}
                className="cursor-pointer rounded-xl bg-slate-900/5 p-2 text-slate-700 hover:bg-slate-900/12 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/15"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={jumpToToday}
              className="cursor-pointer rounded-xl bg-indigo-500/15 px-3 py-1.5 text-xs font-bold text-indigo-700 transition hover:bg-indigo-600 hover:text-white dark:text-indigo-300"
            >
              Today
            </button>
          </div>

          <div className="mb-1.5 grid grid-cols-7 text-center">
            {WEEKDAYS.map((wd) => (
              <span
                key={wd}
                className="py-1 text-[10px] font-bold tracking-wider text-slate-500 uppercase sm:text-[11px] dark:text-slate-400"
              >
                {wd}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {cells.map((cell) => {
              const items = byDay.get(cell.key) || []
              const isToday = cell.key === todayKey
              const isSelected = cell.key === selectedKey
              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    setSelectedKey(cell.key)
                    if (!cell.inMonth) {
                      setViewYear(cell.year)
                      setViewMonth(cell.month)
                    }
                    if (window.innerWidth < 1280 && items.length > 0) {
                      window.setTimeout(() => {
                        selectedPanelRef.current?.scrollIntoView({
                          behavior: 'smooth',
                          block: 'nearest',
                        })
                      }, 80)
                    }
                  }}
                  style={{ touchAction: 'pan-y' }}
                  className={`flex min-h-[48px] cursor-pointer flex-col items-start justify-between rounded-xl p-1 text-left transition sm:min-h-[82px] sm:rounded-2xl sm:p-2 ${
                    isSelected
                      ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/30 dark:bg-indigo-500/90'
                      : isToday
                        ? 'bg-indigo-500/12 ring-2 ring-indigo-500/50 hover:bg-indigo-500/20'
                        : cell.inMonth
                          ? 'bg-slate-900/4 hover:bg-slate-900/10 dark:bg-white/5 dark:hover:bg-white/10'
                          : 'opacity-40 hover:opacity-75'
                  }`}
                >
                  <span
                    className={`font-mono-num text-xs font-bold ${
                      isSelected
                        ? 'text-white'
                        : isToday
                          ? 'text-indigo-600 dark:text-indigo-300'
                          : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {cell.day}
                  </span>

                  {items.length > 0 && (
                    <div className="mt-1 flex w-full flex-col gap-0.5">
                      {/* Mobile dots */}
                      <div className="flex flex-wrap gap-1 sm:hidden">
                        {items.slice(0, 3).map((it) => {
                          const future = new Date(it.targetDate).getTime() >= now
                          return (
                            <span
                              key={it.id}
                              className={`h-1.5 w-1.5 rounded-full ${
                                isSelected
                                  ? 'bg-white'
                                  : future
                                    ? 'bg-emerald-400'
                                    : 'bg-amber-400'
                              }`}
                            />
                          )
                        })}
                      </div>
                      {/* Desktop mini chips */}
                      <div className="hidden w-full flex-col gap-0.5 sm:flex">
                        {items.slice(0, 2).map((it) => {
                          const future = new Date(it.targetDate).getTime() >= now
                          return (
                            <span
                              key={it.id}
                              className={`truncate rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                                isSelected
                                  ? 'bg-white/25 text-white'
                                  : future
                                    ? 'bg-emerald-500/18 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-amber-500/18 text-amber-700 dark:text-amber-300'
                              }`}
                            >
                              {it.title}
                            </span>
                          )
                        })}
                        {items.length > 2 && (
                          <span
                            className={`text-[10px] font-bold ${
                              isSelected ? 'text-white/80' : 'text-slate-500 dark:text-slate-400'
                            }`}
                          >
                            +{items.length - 2} more
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Selected Day Tracker Drawer */}
        <motion.div
          ref={selectedPanelRef}
          key={selectedKey}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="glass-panel flex min-w-0 flex-col gap-4 rounded-3xl p-4 sm:p-5"
        >
          <div className="flex items-start justify-between gap-2 border-b border-slate-200/70 pb-3 dark:border-white/10">
            <div>
              <p className="text-[10px] font-bold tracking-widest text-indigo-500 uppercase dark:text-indigo-300">
                {selectedKey === todayKey ? 'Today' : 'Selected Date'}
              </p>
              <h3 className="mt-0.5 text-lg font-extrabold text-slate-900 dark:text-white">
                {selectedDateObj.toLocaleDateString(undefined, {
                  weekday: 'long',
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </h3>
            </div>
            <button
              type="button"
              onClick={() => onCreateOnDate(new Date(`${selectedKey}T09:00:00`).toISOString())}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 to-indigo-600 px-3 py-2 text-xs font-bold text-white shadow-md transition hover:brightness-110"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Add Here
            </button>
          </div>

          {selectedMoments.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center py-10 text-center">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900/5 text-slate-400 dark:bg-white/8">
                <Clock className="h-6 w-6" />
              </div>
              <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                No moments on this date
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Click &ldquo;Add Here&rdquo; to schedule a countdown or log a memory!
              </p>
            </div>
          ) : (
            <div className="space-y-3 xl:overflow-y-auto">
              {selectedMoments.map((m) => {
                const eff = getEffectiveTargetDate(m.targetDate, now, m.repeat)
                const b = calculateTimeDiff(eff, now, m.startDate)
                const folder = m.folderId ? folderMap.get(m.folderId) : undefined
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onOpen(m)}
                    className="w-full cursor-pointer space-y-2.5 rounded-2xl border border-slate-200/70 bg-white/60 p-3.5 text-left transition hover:-translate-y-0.5 hover:shadow-lg dark:border-white/10 dark:bg-white/6"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        <StatusBadge breakdown={b} />
                        <RepeatBadge repeat={m.repeat} />
                      </div>
                      {folder && (
                        <span
                          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                          style={{ backgroundColor: `${folder.color}22`, color: folder.color }}
                        >
                          {folder.emoji} {folder.name}
                        </span>
                      )}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                        {m.title}
                      </h4>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {formatReadableDate(eff, m.includeTime)}
                      </p>
                    </div>
                    <CountdownDisplay targetDate={eff} now={now} variant="card" />
                  </button>
                )
              })}
            </div>
          )}
        </motion.div>
      </div>
    </div>
  )
}
