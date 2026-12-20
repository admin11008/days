import { useState } from 'react'
import { motion } from 'framer-motion'
import { Calculator, Copy, Check, Plus, X } from 'lucide-react'
import {
  calculateTimeDiff,
  formatReadableDate,
  formatSummaryLine,
  toDateTimeLocalValue,
} from '../lib/timeUtils'
import { CountdownDisplay, StatusBadge } from './CountdownDisplay'

interface DateCalculatorModalProps {
  now: number
  onSaveAsMoment: (targetIso: string, title: string) => void
  onClose: () => void
}

export function DateCalculatorModal({
  now,
  onSaveAsMoment,
  onClose,
}: DateCalculatorModalProps) {
  const [dateInput, setDateInput] = useState(() => {
    const d = new Date()
    d.setDate(d.getDate() + 30)
    d.setHours(0, 0, 0, 0)
    return toDateTimeLocalValue(d.toISOString())
  })
  const [label, setLabel] = useState('')
  const [copied, setCopied] = useState(false)

  const targetIso = (() => {
    const d = new Date(dateInput)
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
  })()

  const b = calculateTimeDiff(targetIso, now)

  const handleCopy = async () => {
    const txt = `${label.trim() ? `${label.trim()}: ` : ''}${formatSummaryLine(b)} (${formatReadableDate(targetIso, true)})`
    try {
      await navigator.clipboard.writeText(txt)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="glass-panel-strong w-full max-w-lg space-y-5 rounded-3xl p-6"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-sky-500 to-indigo-600 text-white shadow">
              <Calculator className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                Instant Date Calculator
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Any past or future date — live Days, Hours, Min, Sec
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl p-2 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Pick Any Date &amp; Time
            </label>
            <input
              type="datetime-local"
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Title (optional)
            </label>
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="e.g. Birthday, Exam Day..."
              className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/10 dark:text-white"
            />
          </div>
        </div>

        {/* Live Calculation Hero */}
        <div className="space-y-3 rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 p-5 text-white shadow-xl">
          <div className="flex items-center justify-between gap-2">
            <StatusBadge breakdown={b} onCover />
            <span className="text-[11px] font-medium text-white/70">
              {b.status === 'future'
                ? 'Remaining until date'
                : b.status === 'past'
                  ? 'Time elapsed since date'
                  : 'Exact moment!'}
            </span>
          </div>
          <CountdownDisplay targetDate={targetIso} now={now} variant="card" onCover />
          <div className="grid grid-cols-2 gap-2 pt-2 text-[11px]">
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <p className="text-white/60">Years / Months / Days</p>
              <p className="font-mono-num text-sm font-bold">
                {b.years}y {b.months}m {b.remDays}d
              </p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <p className="text-white/60">Total Weeks</p>
              <p className="font-mono-num text-sm font-bold">{b.totalWeeks.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <p className="text-white/60">Total Hours</p>
              <p className="font-mono-num text-sm font-bold">{b.totalHours.toLocaleString()}</p>
            </div>
            <div className="rounded-xl bg-white/10 px-3 py-2">
              <p className="text-white/60">Total Seconds</p>
              <p className="font-mono-num text-sm font-bold">{b.totalSeconds.toLocaleString()}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-300/80 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-white/15 dark:text-slate-200 dark:hover:bg-white/10"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied!' : 'Copy Result'}
          </button>
          <button
            type="button"
            onClick={() => {
              onSaveAsMoment(targetIso, label.trim())
              onClose()
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-600 px-4 py-2 text-xs font-bold text-white shadow-lg"
          >
            <Plus className="h-4 w-4" />
            Save as Moment
          </button>
        </div>
      </motion.div>
    </div>
  )
}
