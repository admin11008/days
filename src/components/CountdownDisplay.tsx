import { Bell, Repeat } from 'lucide-react'
import { calculateTimeDiff, formatRepeatLabel, pad2, type TimeBreakdown } from '../lib/timeUtils'
import { formatReminderShort } from '../lib/notifications'
import type { ReminderOffset, RepeatRule } from '../types'

export function ReminderBadge({
  reminders,
  onCover = false,
}: {
  reminders?: ReminderOffset[]
  onCover?: boolean
}) {
  if (!reminders || reminders.length === 0) return null
  const label =
    reminders.length === 1
      ? formatReminderShort(reminders[0].minutesBefore)
      : `${reminders.length}`
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
        onCover
          ? 'bg-violet-500/30 text-violet-100 ring-1 ring-violet-300/40 backdrop-blur-md'
          : 'bg-violet-500/15 text-violet-700 ring-1 ring-violet-500/25 dark:text-violet-300 dark:ring-violet-400/25'
      }`}
      title={`${reminders.length} reminder${reminders.length === 1 ? '' : 's'} set`}
    >
      <Bell className="h-2.5 w-2.5" />
      {label}
    </span>
  )
}

export function RepeatBadge({
  repeat,
  onCover = false,
}: {
  repeat?: RepeatRule | null
  onCover?: boolean
}) {
  const label = formatRepeatLabel(repeat)
  if (!label) return null
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide ${
        onCover
          ? 'bg-sky-500/25 text-sky-100 ring-1 ring-sky-300/40 backdrop-blur-md'
          : 'bg-sky-500/15 text-sky-700 ring-1 ring-sky-500/25 dark:text-sky-300 dark:ring-sky-400/25'
      }`}
    >
      <Repeat className="h-2.5 w-2.5" />
      {label}
    </span>
  )
}

interface CountdownDisplayProps {
  targetDate: string
  now: number
  startDate?: string
  variant?: 'hero' | 'card' | 'compact' | 'pill'
  onCover?: boolean
}

export function StatusBadge({
  breakdown,
  onCover = false,
}: {
  breakdown: TimeBreakdown
  onCover?: boolean
}) {
  if (breakdown.status === 'future') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${
          onCover
            ? 'bg-emerald-500/25 text-emerald-100 ring-1 ring-emerald-300/40 backdrop-blur-md'
            : 'bg-emerald-500/15 text-emerald-700 ring-1 ring-emerald-500/25 dark:text-emerald-300 dark:ring-emerald-400/25'
        }`}
      >
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
        Upcoming
      </span>
    )
  }
  if (breakdown.status === 'past') {
    return (
      <span
        className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${
          onCover
            ? 'bg-amber-500/25 text-amber-100 ring-1 ring-amber-300/40 backdrop-blur-md'
            : 'bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/25 dark:text-amber-300 dark:ring-amber-400/25'
        }`}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-amber-400" />
        Elapsed
      </span>
    )
  }
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${
        onCover
          ? 'bg-pink-500/35 text-white ring-1 ring-pink-300/50 backdrop-blur-md'
          : 'bg-pink-500/15 text-pink-700 ring-1 ring-pink-500/30 dark:text-pink-300'
      }`}
    >
      <span className="h-1.5 w-1.5 animate-ping rounded-full bg-pink-400" />
      Now
    </span>
  )
}

export function CountdownDisplay({
  targetDate,
  now,
  startDate,
  variant = 'card',
  onCover = false,
}: CountdownDisplayProps) {
  const b = calculateTimeDiff(targetDate, now, startDate)

  const units = [
    { label: 'Days', value: b.days.toLocaleString() },
    { label: 'Hrs', value: pad2(b.hours) },
    { label: 'Min', value: pad2(b.minutes) },
    { label: 'Sec', value: pad2(b.seconds) },
  ]

  const suffix =
    b.status === 'future' ? 'left' : b.status === 'past' ? 'ago' : 'right now'

  if (variant === 'pill') {
    const colorClass =
      b.status === 'future'
        ? 'text-emerald-600 dark:text-emerald-300'
        : b.status === 'past'
          ? 'text-amber-600 dark:text-amber-300'
          : 'text-pink-500'
    return (
      <span className={`font-mono-num text-xs font-semibold ${colorClass}`}>
        {b.days.toLocaleString()}d {pad2(b.hours)}h {pad2(b.minutes)}m {pad2(b.seconds)}s{' '}
        <span className="font-sans text-[11px] font-medium opacity-75">{suffix}</span>
      </span>
    )
  }

  if (variant === 'compact') {
    const valueColor = onCover
      ? 'text-white'
      : b.status === 'future'
        ? 'text-slate-900 dark:text-white'
        : 'text-slate-900 dark:text-white'
    const unitColor = onCover
      ? 'text-white/70'
      : b.status === 'future'
        ? 'text-emerald-700/80 dark:text-emerald-300/85'
        : 'text-amber-700/80 dark:text-amber-300/85'

    return (
      <div className="flex items-baseline gap-2.5 sm:gap-3">
        {units.map((u) => (
          <div key={u.label} className="flex items-baseline gap-0.5">
            <span className={`font-mono-num text-base font-bold sm:text-lg ${valueColor}`}>
              {u.value}
            </span>
            <span className={`text-[10px] font-semibold uppercase ${unitColor}`}>
              {u.label[0]}
            </span>
          </div>
        ))}
        <span
          className={`hidden text-[11px] font-medium sm:inline ${
            onCover ? 'text-white/70' : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {suffix}
        </span>
      </div>
    )
  }

  if (variant === 'hero') {
    return (
      <div className="grid grid-cols-4 gap-2.5 sm:gap-4">
        {units.map((u) => (
          <div
            key={u.label}
            className="flex flex-col items-center justify-center rounded-2xl bg-black/30 px-2 py-4 ring-1 ring-white/20 backdrop-blur-md sm:px-4 sm:py-5"
          >
            <span className="font-mono-num text-2xl font-bold tracking-tight text-white sm:text-5xl">
              {u.value}
            </span>
            <span className="mt-1 text-[10px] font-semibold tracking-widest text-white/75 uppercase sm:text-xs">
              {u.label}
            </span>
          </div>
        ))}
      </div>
    )
  }

  // Default: 'card'
  const tileClass = onCover
    ? 'bg-black/35 text-white ring-1 ring-white/20 backdrop-blur-md'
    : b.status === 'future'
      ? 'bg-emerald-500/10 text-slate-900 ring-1 ring-emerald-500/20 dark:bg-emerald-400/10 dark:text-white dark:ring-emerald-400/20'
      : 'bg-amber-500/10 text-slate-900 ring-1 ring-amber-500/20 dark:bg-amber-400/10 dark:text-white dark:ring-amber-400/20'

  const labelClass = onCover
    ? 'text-white/75'
    : b.status === 'future'
      ? 'text-emerald-700/80 dark:text-emerald-300/85'
      : 'text-amber-700/80 dark:text-amber-300/85'

  return (
    <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
      {units.map((u) => (
        <div
          key={u.label}
          className={`flex flex-col items-center justify-center rounded-xl px-1.5 py-2 sm:py-2.5 ${tileClass}`}
        >
          <span className="font-mono-num text-base font-bold leading-none sm:text-xl">
            {u.value}
          </span>
          <span className={`mt-1 text-[9px] font-semibold tracking-wider uppercase ${labelClass}`}>
            {u.label}
          </span>
        </div>
      ))}
    </div>
  )
}
