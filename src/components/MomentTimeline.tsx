import { motion } from 'framer-motion'
import { Calendar, Sparkles } from 'lucide-react'
import type { Folder, MomentItem } from '../types'
import { calculateTimeDiff, formatReadableDate, getEffectiveTargetDate } from '../lib/timeUtils'
import { CountdownDisplay, ReminderBadge, RepeatBadge, StatusBadge } from './CountdownDisplay'

interface MomentTimelineProps {
  moments: MomentItem[]
  folders: Folder[]
  now: number
  onOpen: (moment: MomentItem) => void
}

export function MomentTimeline({ moments, folders, now, onOpen }: MomentTimelineProps) {
  const folderMap = new Map(folders.map((f) => [f.id, f]))

  const withEffective = moments.map((m) => ({
    moment: m,
    effectiveTarget: getEffectiveTargetDate(m.targetDate, now, m.repeat),
  }))

  const sorted = [...withEffective].sort(
    (a, b) => new Date(a.effectiveTarget).getTime() - new Date(b.effectiveTarget).getTime(),
  )
  const past = sorted.filter((x) => new Date(x.effectiveTarget).getTime() < now)
  const upcoming = sorted.filter((x) => new Date(x.effectiveTarget).getTime() >= now)

  const renderNode = ({ moment: m, effectiveTarget }: { moment: MomentItem; effectiveTarget: string }, side: 'past' | 'future') => {
    const b = calculateTimeDiff(effectiveTarget, now, m.startDate)
    const folder = m.folderId ? folderMap.get(m.folderId) : undefined
    return (
      <motion.div
        key={m.id}
        layout
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative flex gap-4 pl-8 sm:pl-10"
      >
        {/* Node dot */}
        <span
          className={`absolute top-5 left-2.5 h-3.5 w-3.5 rounded-full ring-4 sm:left-3.5 ${
            side === 'future'
              ? 'bg-emerald-400 ring-emerald-500/25'
              : 'bg-amber-400 ring-amber-500/25'
          }`}
        />

        <button
          type="button"
          onClick={() => onOpen(m)}
          className="glass-panel flex w-full cursor-pointer flex-col gap-3 rounded-2xl p-4 text-left transition hover:-translate-y-0.5 hover:shadow-xl sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge breakdown={b} />
              <RepeatBadge repeat={m.repeat} />
              <ReminderBadge reminders={m.reminders} />
              {folder && (
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                  style={{ backgroundColor: `${folder.color}22`, color: folder.color }}
                >
                  {folder.emoji} {folder.name}
                </span>
              )}
            </div>
            <h3 className="truncate text-base font-bold text-slate-900 dark:text-white">
              {m.title}
            </h3>
            <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <Calendar className="h-3 w-3" />
              {formatReadableDate(effectiveTarget, m.includeTime)}
            </p>
          </div>
          <div className="shrink-0 rounded-xl bg-slate-900/5 px-3 py-2 dark:bg-white/6">
            <CountdownDisplay targetDate={effectiveTarget} now={now} variant="compact" />
          </div>
        </button>
      </motion.div>
    )
  }

  return (
    <div className="relative space-y-4 py-2">
      {/* Vertical spine */}
      <div className="absolute top-0 bottom-0 left-4 w-0.5 rounded-full bg-gradient-to-b from-amber-500/50 via-indigo-500/60 to-emerald-500/50 sm:left-5" />

      {past.map((m) => renderNode(m, 'past'))}

      {/* Glowing NOW divider */}
      <div className="relative flex items-center gap-3 py-2 pl-8 sm:pl-10">
        <span className="absolute left-2 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-indigo-500 shadow-lg shadow-indigo-500/50 ring-4 ring-indigo-500/30 sm:left-3">
          <Sparkles className="h-2.5 w-2.5 text-white" />
        </span>
        <div className="flex flex-1 items-center gap-3">
          <span className="rounded-full bg-gradient-to-r from-indigo-500 to-pink-500 px-3 py-1 text-[11px] font-bold tracking-wider text-white uppercase shadow">
            Now • {new Date(now).toLocaleTimeString()}
          </span>
          <div className="h-px flex-1 bg-indigo-500/35" />
        </div>
      </div>

      {upcoming.map((m) => renderNode(m, 'future'))}
    </div>
  )
}
