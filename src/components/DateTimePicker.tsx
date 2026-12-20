import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Check,
  X,
} from 'lucide-react'
import { pad2 } from '../lib/timeUtils'

interface DateTimePickerProps {
  /** Value format: 'YYYY-MM-DDTHH:mm' when includeTime=true, or 'YYYY-MM-DD' when false */
  value: string
  onChange: (value: string) => void
  includeTime?: boolean
  placeholder?: string
  allowClear?: boolean
  className?: string
}

const MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa']

function parseValue(value: string, includeTime: boolean): Date {
  if (!value) {
    const d = new Date()
    d.setSeconds(0, 0)
    return d
  }
  const iso = includeTime
    ? value.includes('T')
      ? value
      : `${value}T00:00`
    : `${value.slice(0, 10)}T00:00:00`
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) {
    const fallback = new Date()
    fallback.setSeconds(0, 0)
    return fallback
  }
  return d
}

function formatOutput(d: Date, includeTime: boolean): string {
  const datePart = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
  if (!includeTime) return datePart
  return `${datePart}T${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function formatDisplay(value: string, includeTime: boolean): string {
  if (!value) return ''
  const d = parseValue(value, includeTime)
  const dateStr = d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  if (!includeTime) return dateStr
  const timeStr = d.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  })
  return `${dateStr} • ${timeStr}`
}

/** Interactive radial clock dial for Hour (1-12) or Minute (00-55) */
function ClockDial({
  mode,
  hour12,
  minute,
  onPickHour,
  onPickMinute,
}: {
  mode: 'hour' | 'minute'
  hour12: number
  minute: number
  onPickHour: (h: number) => void
  onPickMinute: (m: number) => void
}) {
  const radius = 84
  const center = 104

  const items =
    mode === 'hour'
      ? [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
      : [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55]

  const activeAngle =
    mode === 'hour'
      ? ((hour12 % 12) * 30 - 90) * (Math.PI / 180)
      : (minute * 6 - 90) * (Math.PI / 180)

  const handX = center + radius * Math.cos(activeAngle)
  const handY = center + radius * Math.sin(activeAngle)

  return (
    <div className="relative mx-auto h-[208px] w-[208px] rounded-full bg-slate-900/6 ring-1 ring-slate-300/60 select-none dark:bg-white/6 dark:ring-white/12">
      {/* Hand line */}
      <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 208 208">
        <defs>
          <linearGradient id="clockGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
        </defs>
        <line
          x1={center}
          y1={center}
          x2={handX}
          y2={handY}
          stroke="#6366f1"
          strokeOpacity="0.85"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <circle cx={center} cy={center} r="4.5" fill="#6366f1" />
      </svg>

      {items.map((num, idx) => {
        const angle = (idx * 30 - 90) * (Math.PI / 180)
        const x = center + radius * Math.cos(angle)
        const y = center + radius * Math.sin(angle)
        const active = mode === 'hour' ? hour12 === num : minute === num

        return (
          <button
            key={num}
            type="button"
            onClick={() => (mode === 'hour' ? onPickHour(num) : onPickMinute(num))}
            className={`font-mono-num absolute flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-xs font-bold transition ${
              active
                ? 'scale-110 bg-gradient-to-br from-emerald-500 to-indigo-600 text-white shadow-lg shadow-indigo-500/30'
                : 'text-slate-700 hover:bg-indigo-500/15 hover:text-indigo-600 dark:text-slate-200 dark:hover:bg-white/15 dark:hover:text-white'
            }`}
            style={{ left: `${x}px`, top: `${y}px` }}
          >
            {mode === 'minute' ? pad2(num) : num}
          </button>
        )
      })}
    </div>
  )
}

export function DateTimePicker({
  value,
  onChange,
  includeTime = true,
  placeholder = 'Select date & time...',
  allowClear = false,
  className = '',
}: DateTimePickerProps) {
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Date>(() => parseValue(value, includeTime))
  const [viewYear, setViewYear] = useState(() => parseValue(value, includeTime).getFullYear())
  const [viewMonth, setViewMonth] = useState(() => parseValue(value, includeTime).getMonth())
  const [clockMode, setClockMode] = useState<'hour' | 'minute'>('hour')

  useEffect(() => {
    if (open) {
      const parsed = parseValue(value, includeTime)
      setDraft(parsed)
      setViewYear(parsed.getFullYear())
      setViewMonth(parsed.getMonth())
      setClockMode('hour')
    }
  }, [open, value, includeTime])

  // Escape closes picker
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const today = new Date()
  const isToday = (y: number, m: number, d: number) =>
    today.getFullYear() === y && today.getMonth() === m && today.getDate() === d
  const isSelected = (y: number, m: number, d: number) =>
    draft.getFullYear() === y && draft.getMonth() === m && draft.getDate() === d

  const daysGrid = useMemo(() => {
    const firstDay = new Date(viewYear, viewMonth, 1).getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const prevMonthDays = new Date(viewYear, viewMonth, 0).getDate()

    const cells: Array<{ year: number; month: number; day: number; inMonth: boolean }> = []
    for (let i = firstDay - 1; i >= 0; i--) {
      const m = viewMonth === 0 ? 11 : viewMonth - 1
      const y = viewMonth === 0 ? viewYear - 1 : viewYear
      cells.push({ year: y, month: m, day: prevMonthDays - i, inMonth: false })
    }
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({ year: viewYear, month: viewMonth, day: d, inMonth: true })
    }
    while (cells.length < 42) {
      const nextDay = cells.length - (firstDay + daysInMonth) + 1
      const m = viewMonth === 11 ? 0 : viewMonth + 1
      const y = viewMonth === 11 ? viewYear + 1 : viewYear
      cells.push({ year: y, month: m, day: nextDay, inMonth: false })
    }
    return cells
  }, [viewYear, viewMonth])

  const yearOptions = useMemo(() => {
    const start = today.getFullYear() - 100
    const end = today.getFullYear() + 50
    const arr: number[] = []
    for (let y = start; y <= end; y++) arr.push(y)
    return arr
  }, [])

  const hour24 = draft.getHours()
  const isPm = hour24 >= 12
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12
  const minute = draft.getMinutes()

  const setDatePart = (y: number, m: number, d: number) => {
    const next = new Date(draft)
    next.setFullYear(y, m, d)
    setDraft(next)
    setViewYear(y)
    setViewMonth(m)
  }

  const setHour12 = (h: number, pm = isPm) => {
    const next = new Date(draft)
    const h24 = pm ? (h === 12 ? 12 : h + 12) : h === 12 ? 0 : h
    next.setHours(h24)
    setDraft(next)
  }

  const setMinuteVal = (m: number) => {
    const next = new Date(draft)
    next.setMinutes(Math.max(0, Math.min(59, m)))
    setDraft(next)
  }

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

  const applyPreset = (offsetDays: number, resetMidnight = false) => {
    const next = new Date()
    next.setDate(next.getDate() + offsetDays)
    if (resetMidnight) next.setHours(0, 0, 0, 0)
    else next.setSeconds(0, 0)
    setDraft(next)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
  }

  const handleConfirm = () => {
    onChange(formatOutput(draft, includeTime))
    setOpen(false)
  }

  const displayStr = formatDisplay(value, includeTime)

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`group flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2.5 text-left text-sm font-semibold text-slate-900 transition outline-none hover:border-indigo-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/10 dark:text-white dark:hover:border-indigo-400/70 ${className}`}
      >
        <span className="flex min-w-0 items-center gap-2 truncate">
          <CalendarIcon className="h-4 w-4 shrink-0 text-indigo-500 transition group-hover:scale-110 dark:text-indigo-400" />
          <span className={`truncate ${displayStr ? '' : 'font-normal text-slate-400'}`}>
            {displayStr || placeholder}
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {allowClear && value && (
            <span
              role="button"
              tabIndex={0}
              onClick={(e) => {
                e.stopPropagation()
                onChange('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation()
                  onChange('')
                }
              }}
              className="rounded-md p-0.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
              title="Clear date"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          {includeTime && (
            <Clock className="h-4 w-4 text-emerald-500 transition group-hover:scale-110 dark:text-emerald-400" />
          )}
        </span>
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && (
              <div
                className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5"
                onClick={(e) => {
                  if (e.target === e.currentTarget) setOpen(false)
                }}
              >
                <motion.div
                  initial={{ opacity: 0, scale: 0.94, y: 14 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95, y: 10 }}
                  transition={{ duration: 0.18 }}
                  className={`glass-panel-strong flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-3xl shadow-2xl ${
                    includeTime ? 'max-w-[660px]' : 'max-w-[360px]'
                  }`}
                >
                  {/* Header */}
                  <div className="flex items-center justify-between border-b border-slate-200/70 bg-gradient-to-r from-indigo-500/10 via-purple-500/10 to-emerald-500/10 px-5 py-3.5 dark:border-white/10">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-indigo-600 text-white shadow">
                        <CalendarIcon className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="text-[10px] font-bold tracking-widest text-slate-500 uppercase dark:text-slate-400">
                          {includeTime ? 'Select Date & Time' : 'Select Date'}
                        </p>
                        <p className="font-mono-num text-sm font-bold text-slate-900 dark:text-white">
                          {draft.toLocaleDateString(undefined, {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                            year: 'numeric',
                          })}
                          {includeTime && ` • ${pad2(hour12)}:${pad2(minute)} ${isPm ? 'PM' : 'AM'}`}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="cursor-pointer rounded-xl p-1.5 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10"
                      aria-label="Close picker"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  {/* Body: Calendar + Optional Clock */}
                  <div
                    className={`min-h-0 flex-1 overflow-y-auto overscroll-contain p-4 sm:p-5 ${
                      includeTime
                        ? 'grid grid-cols-1 gap-5 md:grid-cols-[1.15fr_1fr]'
                        : ''
                    }`}
                  >
                    {/* Calendar Panel */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={prevMonth}
                          className="cursor-pointer rounded-xl bg-slate-900/5 p-2 text-slate-700 transition hover:bg-slate-900/12 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/15"
                          aria-label="Previous month"
                        >
                          <ChevronLeft className="h-4 w-4" />
                        </button>

                        <div className="flex items-center gap-1.5">
                          <select
                            value={viewMonth}
                            onChange={(e) => setViewMonth(Number(e.target.value))}
                            className="cursor-pointer rounded-lg bg-slate-900/5 px-2 py-1 text-xs font-bold text-slate-900 outline-none dark:bg-white/10 dark:text-white"
                          >
                            {MONTHS.map((m, idx) => (
                              <option key={m} value={idx} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                                {m}
                              </option>
                            ))}
                          </select>
                          <select
                            value={viewYear}
                            onChange={(e) => setViewYear(Number(e.target.value))}
                            className="font-mono-num cursor-pointer rounded-lg bg-slate-900/5 px-2 py-1 text-xs font-bold text-slate-900 outline-none dark:bg-white/10 dark:text-white"
                          >
                            {yearOptions.map((y) => (
                              <option key={y} value={y} className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                                {y}
                              </option>
                            ))}
                          </select>
                        </div>

                        <button
                          type="button"
                          onClick={nextMonth}
                          className="cursor-pointer rounded-xl bg-slate-900/5 p-2 text-slate-700 transition hover:bg-slate-900/12 dark:bg-white/8 dark:text-slate-200 dark:hover:bg-white/15"
                          aria-label="Next month"
                        >
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>

                      {/* Weekdays */}
                      <div className="grid grid-cols-7 text-center">
                        {WEEKDAYS.map((wd) => (
                          <span
                            key={wd}
                            className="py-1 text-[10px] font-bold tracking-wider text-slate-400 uppercase"
                          >
                            {wd}
                          </span>
                        ))}
                      </div>

                      {/* Days grid */}
                      <div className="grid grid-cols-7 gap-1">
                        {daysGrid.map((cell, i) => {
                          const selected = isSelected(cell.year, cell.month, cell.day)
                          const todayMark = isToday(cell.year, cell.month, cell.day)
                          return (
                            <button
                              key={i}
                              type="button"
                              onClick={() => setDatePart(cell.year, cell.month, cell.day)}
                              className={`font-mono-num flex h-9 cursor-pointer items-center justify-center rounded-xl text-xs font-semibold transition ${
                                selected
                                  ? 'bg-gradient-to-br from-emerald-500 to-indigo-600 font-bold text-white shadow-md shadow-indigo-500/30'
                                  : todayMark
                                    ? 'bg-indigo-500/15 font-bold text-indigo-700 ring-1 ring-indigo-500/40 dark:text-indigo-300'
                                    : cell.inMonth
                                      ? 'text-slate-800 hover:bg-slate-900/8 dark:text-slate-200 dark:hover:bg-white/12'
                                      : 'text-slate-400/60 hover:bg-slate-900/5 dark:text-slate-500/60'
                              }`}
                            >
                              {cell.day}
                            </button>
                          )
                        })}
                      </div>

                      {/* Quick Presets */}
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {[
                          { label: 'Today', days: 0, midnight: false },
                          { label: 'Tomorrow', days: 1, midnight: true },
                          { label: '+7 Days', days: 7, midnight: true },
                          { label: '+30 Days', days: 30, midnight: true },
                        ].map((p) => (
                          <button
                            key={p.label}
                            type="button"
                            onClick={() => applyPreset(p.days, p.midnight)}
                            className="cursor-pointer rounded-full bg-slate-900/6 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition hover:bg-indigo-500 hover:text-white dark:bg-white/8 dark:text-slate-200 dark:hover:bg-indigo-500"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Clock Panel */}
                    {includeTime && (
                      <div className="flex flex-col justify-between gap-3 border-t border-slate-200/70 pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-5 dark:border-white/10">
                        {/* Digital Time Display (click Hour or Minute to switch dial) */}
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setClockMode('hour')}
                            className={`font-mono-num cursor-pointer rounded-2xl px-3 py-2 text-2xl font-extrabold transition ${
                              clockMode === 'hour'
                                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30'
                                : 'bg-slate-900/6 text-slate-700 hover:bg-slate-900/12 dark:bg-white/8 dark:text-slate-200'
                            }`}
                          >
                            {pad2(hour12)}
                          </button>
                          <span className="font-mono-num text-xl font-bold text-slate-400">:</span>
                          <button
                            type="button"
                            onClick={() => setClockMode('minute')}
                            className={`font-mono-num cursor-pointer rounded-2xl px-3 py-2 text-2xl font-extrabold transition ${
                              clockMode === 'minute'
                                ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
                                : 'bg-slate-900/6 text-slate-700 hover:bg-slate-900/12 dark:bg-white/8 dark:text-slate-200'
                            }`}
                          >
                            {pad2(minute)}
                          </button>
                          <div className="ml-1 flex flex-col gap-1">
                            <button
                              type="button"
                              onClick={() => setHour12(hour12, false)}
                              className={`cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-bold transition ${
                                !isPm
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-900/6 text-slate-500 hover:text-slate-900 dark:bg-white/8 dark:text-slate-300'
                              }`}
                            >
                              AM
                            </button>
                            <button
                              type="button"
                              onClick={() => setHour12(hour12, true)}
                              className={`cursor-pointer rounded-lg px-2 py-0.5 text-[11px] font-bold transition ${
                                isPm
                                  ? 'bg-indigo-600 text-white'
                                  : 'bg-slate-900/6 text-slate-500 hover:text-slate-900 dark:bg-white/8 dark:text-slate-300'
                              }`}
                            >
                              PM
                            </button>
                          </div>
                        </div>

                        {/* Interactive Clock Dial */}
                        <ClockDial
                          mode={clockMode}
                          hour12={hour12}
                          minute={minute}
                          onPickHour={(h) => {
                            setHour12(h)
                            setClockMode('minute')
                          }}
                          onPickMinute={(m) => setMinuteVal(m)}
                        />

                        {/* Exact minute fine-tune input */}
                        <div className="flex items-center justify-center gap-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <span>Exact time:</span>
                          <input
                            type="number"
                            min={1}
                            max={12}
                            value={hour12}
                            onChange={(e) => {
                              const v = Math.max(1, Math.min(12, Number(e.target.value) || 12))
                              setHour12(v)
                            }}
                            className="font-mono-num w-12 rounded-lg border border-slate-300/80 bg-white/80 px-1.5 py-1 text-center text-xs text-slate-900 outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
                            aria-label="Hour"
                          />
                          <span>:</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={2}
                            value={pad2(minute)}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '')
                              if (digits === '') {
                                setMinuteVal(0)
                                return
                              }
                              setMinuteVal(Math.max(0, Math.min(59, Number(digits))))
                            }}
                            className="font-mono-num w-12 rounded-lg border border-slate-300/80 bg-white/80 px-1.5 py-1 text-center text-xs text-slate-900 outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
                            aria-label="Minute"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Footer */}
                  <div className="flex items-center justify-end gap-2 border-t border-slate-200/70 px-5 py-3 dark:border-white/10">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirm}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Set {includeTime ? 'Date & Time' : 'Date'}
                    </button>
                  </div>
                </motion.div>
              </div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  )
}
