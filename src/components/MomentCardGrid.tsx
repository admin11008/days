import { motion } from 'framer-motion'
import {
  Film,
  Image as ImageIcon,
  Link2,
  Pencil,
  Pin,
  Trash2,
  Calendar,
} from 'lucide-react'
import { YouTubeIcon } from './Icons'
import type { Folder, MomentItem } from '../types'
import { calculateTimeDiff, formatReadableDate, getEffectiveTargetDate } from '../lib/timeUtils'
import { CountdownDisplay, ReminderBadge, RepeatBadge, StatusBadge } from './CountdownDisplay'
import { useMomentCover } from './MediaEmbed'

interface MomentCardProps {
  moment: MomentItem
  folder?: Folder
  now: number
  onOpen: (moment: MomentItem) => void
  onEdit: (moment: MomentItem) => void
  onDelete: (moment: MomentItem) => void
  onTogglePin: (id: string) => void
}

export function MomentCardGrid({
  moment,
  folder,
  now,
  onOpen,
  onEdit,
  onDelete,
  onTogglePin,
}: MomentCardProps) {
  const cover = useMomentCover(moment)
  const effectiveTarget = getEffectiveTargetDate(moment.targetDate, now, moment.repeat)
  const breakdown = calculateTimeDiff(effectiveTarget, now, moment.startDate)
  const photoCount = moment.media.filter((m) => m.kind === 'image').length
  const videoCount = moment.media.filter((m) => m.kind === 'video').length
  const ytCount = moment.links.filter((l) => l.platform === 'youtube').length
  const otherLinksCount = moment.links.filter((l) => l.platform !== 'youtube').length

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      whileHover={{ y: -4 }}
      transition={{ duration: 0.22 }}
      onClick={() => onOpen(moment)}
      className="group relative flex cursor-pointer flex-col overflow-hidden rounded-3xl border border-white/25 shadow-xl transition hover:shadow-2xl dark:border-white/12"
    >
      {/* Background Cover (photo / YouTube thumbnail / rich gradient) */}
      {cover.type === 'image' ? (
        <div
          className="absolute inset-0 bg-cover bg-center transition-transform duration-700 group-hover:scale-105"
          style={{ backgroundImage: `url("${cover.value}")` }}
        />
      ) : (
        <div className="absolute inset-0" style={{ background: cover.value }} />
      )}

      {/* Readability gradient veil */}
      <div
        className={`absolute inset-0 ${
          cover.type === 'image'
            ? 'bg-gradient-to-t from-slate-950/95 via-slate-950/70 to-slate-950/48 backdrop-blur-[1px]'
            : 'bg-gradient-to-t from-slate-950/90 via-slate-950/50 to-slate-950/30'
        }`}
      />

      {/* Content */}
      <div className="relative z-10 flex h-full flex-col justify-between gap-4 p-4 sm:p-5">
        {/* Top Row: Status + Folder + Quick Actions */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge breakdown={breakdown} onCover />
            <RepeatBadge repeat={moment.repeat} onCover />
            <ReminderBadge reminders={moment.reminders} onCover />
            {folder && (
              <span
                className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/25 backdrop-blur-md"
                style={{ backgroundColor: `${folder.color}55` }}
              >
                <span>{folder.emoji}</span>
                <span className="max-w-[110px] truncate">{folder.name}</span>
              </span>
            )}
          </div>

          <div
            className="flex items-center gap-1"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onTogglePin(moment.id)}
              className={`cursor-pointer rounded-lg p-1.5 backdrop-blur-md transition ${
                moment.pinned
                  ? 'bg-pink-500/40 text-pink-100 ring-1 ring-pink-300/40'
                  : 'bg-black/30 text-white/75 opacity-0 group-hover:opacity-100 hover:bg-black/50 hover:text-white'
              }`}
              title={moment.pinned ? 'Unpin' : 'Pin to top'}
            >
              <Pin className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onEdit(moment)}
              className="cursor-pointer rounded-lg bg-black/30 p-1.5 text-white/75 opacity-0 backdrop-blur-md transition group-hover:opacity-100 hover:bg-black/50 hover:text-white"
              title="Edit moment"
            >
              <Pencil className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(moment)}
              className="cursor-pointer rounded-lg bg-black/30 p-1.5 text-white/75 opacity-0 backdrop-blur-md transition group-hover:opacity-100 hover:bg-rose-500/70 hover:text-white"
              title="Delete moment"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Middle: Title + Notes */}
        <div className="my-2">
          <h3 className="line-clamp-2 text-lg font-extrabold leading-snug tracking-tight text-white drop-shadow sm:text-xl">
            {moment.title}
          </h3>
          {moment.details && (
            <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-white/85 drop-shadow">
              {moment.details}
            </p>
          )}
        </div>

        {/* Bottom: Live Countdown + Progress + Date & Media Badges */}
        <div className="space-y-3">
          <CountdownDisplay
            targetDate={effectiveTarget}
            now={now}
            startDate={moment.startDate}
            variant="card"
            onCover
          />

          {breakdown.progressPct !== null && (
            <div className="space-y-1">
              <div className="flex justify-between text-[10px] font-semibold text-white/75">
                <span>Journey progress</span>
                <span className="font-mono-num">{breakdown.progressPct.toFixed(1)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-700"
                  style={{ width: `${breakdown.progressPct}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-t border-white/15 pt-2.5 text-[11px] text-white/80">
            <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
              <Calendar className="h-3 w-3 shrink-0 opacity-75" />
              <span className="truncate">
                {formatReadableDate(effectiveTarget, moment.includeTime)}
              </span>
            </span>

            <div className="flex shrink-0 items-center gap-1.5">
              {photoCount > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold">
                  <ImageIcon className="h-2.5 w-2.5" /> {photoCount}
                </span>
              )}
              {videoCount > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-sky-500/30 px-1.5 py-0.5 text-[10px] font-semibold">
                  <Film className="h-2.5 w-2.5" /> {videoCount}
                </span>
              )}
              {ytCount > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-red-600/80 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                  <YouTubeIcon className="h-2.5 w-2.5" /> {ytCount}
                </span>
              )}
              {otherLinksCount > 0 && (
                <span className="inline-flex items-center gap-0.5 rounded-md bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold">
                  <Link2 className="h-2.5 w-2.5" /> {otherLinksCount}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </motion.article>
  )
}
