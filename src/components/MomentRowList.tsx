import { motion } from 'framer-motion'
import { Calendar, Film, Image as ImageIcon, Link2, Pencil, Pin, Trash2 } from 'lucide-react'
import { YouTubeIcon } from './Icons'
import type { Folder, MomentItem } from '../types'
import { calculateTimeDiff, formatReadableDate, getEffectiveTargetDate } from '../lib/timeUtils'
import { CountdownDisplay, ReminderBadge, RepeatBadge, StatusBadge } from './CountdownDisplay'
import { useMomentCover } from './MediaEmbed'

interface MomentRowListProps {
  moment: MomentItem
  folder?: Folder
  now: number
  onOpen: (moment: MomentItem) => void
  onEdit: (moment: MomentItem) => void
  onDelete: (moment: MomentItem) => void
  onTogglePin: (id: string) => void
}

export function MomentRowList({
  moment,
  folder,
  now,
  onOpen,
  onEdit,
  onDelete,
  onTogglePin,
}: MomentRowListProps) {
  const cover = useMomentCover(moment)
  const effectiveTarget = getEffectiveTargetDate(moment.targetDate, now, moment.repeat)
  const breakdown = calculateTimeDiff(effectiveTarget, now, moment.startDate)
  const photoCount = moment.media.filter((m) => m.kind === 'image').length
  const videoCount = moment.media.filter((m) => m.kind === 'video').length
  const ytCount = moment.links.filter((l) => l.platform === 'youtube').length

  return (
    <motion.div
      layout
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 8 }}
      onClick={() => onOpen(moment)}
      className="glass-panel group flex cursor-pointer flex-col gap-3 rounded-2xl p-3 transition hover:shadow-xl sm:flex-row sm:items-center sm:gap-4 sm:p-3.5"
    >
      {/* Thumbnail */}
      <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl sm:h-16 sm:w-28">
        {cover.type === 'image' ? (
          <img
            src={cover.value}
            alt={moment.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="h-full w-full" style={{ background: cover.value }} />
        )}
        {ytCount > 0 && (
          <span className="absolute right-1.5 bottom-1.5 rounded bg-red-600 p-1 text-white shadow">
            <YouTubeIcon className="h-3 w-3" />
          </span>
        )}
      </div>

      {/* Main Info */}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-sm font-bold text-slate-900 sm:text-base dark:text-white">
            {moment.title}
          </h3>
          <StatusBadge breakdown={breakdown} />
          <RepeatBadge repeat={moment.repeat} />
          <ReminderBadge reminders={moment.reminders} />
          {folder && (
            <span
              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold"
              style={{ backgroundColor: `${folder.color}22`, color: folder.color }}
            >
              {folder.emoji} {folder.name}
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <Calendar className="h-3 w-3" />
            {formatReadableDate(effectiveTarget, moment.includeTime)}
          </span>
          {photoCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <ImageIcon className="h-3 w-3" /> {photoCount}
            </span>
          )}
          {videoCount > 0 && (
            <span className="inline-flex items-center gap-1">
              <Film className="h-3 w-3" /> {videoCount}
            </span>
          )}
          {moment.links.length > 0 && (
            <span className="inline-flex items-center gap-1">
              <Link2 className="h-3 w-3" /> {moment.links.length}
            </span>
          )}
        </div>
      </div>

      {/* Live Counter + Actions */}
      <div className="flex items-center justify-between gap-4 sm:justify-end">
        <div className="rounded-xl bg-slate-900/5 px-3 py-2 dark:bg-white/6">
          <CountdownDisplay
            targetDate={effectiveTarget}
            now={now}
            variant="compact"
          />
        </div>
        <div
          className="flex shrink-0 items-center gap-1"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => onTogglePin(moment.id)}
            className={`cursor-pointer rounded-lg p-1.5 transition ${
              moment.pinned
                ? 'bg-pink-500/15 text-pink-500'
                : 'text-slate-400 hover:bg-slate-900/6 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white'
            }`}
            title="Pin"
          >
            <Pin className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onEdit(moment)}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-900/6 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white"
            title="Edit"
          >
            <Pencil className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onDelete(moment)}
            className="cursor-pointer rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-500/12 hover:text-rose-500"
            title="Delete"
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </motion.div>
  )
}
