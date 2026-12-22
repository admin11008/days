import { motion } from 'framer-motion'
import { Calendar, ExternalLink, Pencil, Pin, Trash2, Film, Image as ImageIcon } from 'lucide-react'
import type { Folder, MomentItem } from '../types'
import { calculateTimeDiff, formatReadableDate, getEffectiveTargetDate } from '../lib/timeUtils'
import { CountdownDisplay, ReminderBadge, RepeatBadge, StatusBadge } from './CountdownDisplay'
import { EmbedLinkCard, UploadedMediaCard, useMomentCover } from './MediaEmbed'

interface MomentCardFeedProps {
  moment: MomentItem
  folder?: Folder
  now: number
  onOpen: (moment: MomentItem) => void
  onEdit: (moment: MomentItem) => void
  onDelete: (moment: MomentItem) => void
  onTogglePin: (id: string) => void
}

/** YouTube-inspired rich media feed card */
export function MomentCardFeed({
  moment,
  folder,
  now,
  onOpen,
  onEdit,
  onDelete,
  onTogglePin,
}: MomentCardFeedProps) {
  const cover = useMomentCover(moment)
  const effectiveTarget = getEffectiveTargetDate(moment.targetDate, now, moment.repeat)
  const breakdown = calculateTimeDiff(effectiveTarget, now, moment.startDate)
  const primaryYt = moment.links.find((l) => l.platform === 'youtube' || l.platform === 'vimeo')
  const primaryVideo = moment.media.find((m) => m.kind === 'video')
  const primaryPhoto = moment.media.find((m) => m.kind === 'image')

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="glass-panel overflow-hidden rounded-3xl transition hover:shadow-2xl"
    >
      {/* 16:9 YouTube-style Media Showcase */}
      <div className="p-2.5 pb-0 sm:p-3 sm:pb-0">
        {primaryYt ? (
          <EmbedLinkCard link={primaryYt} compact />
        ) : primaryVideo ? (
          <UploadedMediaCard item={primaryVideo} />
        ) : primaryPhoto ? (
          <div onClick={() => onOpen(moment)} className="cursor-pointer">
            <UploadedMediaCard item={primaryPhoto} />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => onOpen(moment)}
            className="group relative aspect-video w-full cursor-pointer overflow-hidden rounded-2xl text-left"
          >
            {cover.type === 'image' ? (
              <img
                src={cover.value}
                alt={moment.title}
                className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
            ) : (
              <div className="h-full w-full" style={{ background: cover.value }} />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
            <div className="absolute inset-x-4 bottom-4">
              <CountdownDisplay
                targetDate={effectiveTarget}
                now={now}
                startDate={moment.startDate}
                variant="card"
                onCover
              />
            </div>
          </button>
        )}
      </div>

      {/* YouTube-style video info footer */}
      <div className="space-y-3 p-4">
        {/* Live counter strip when media takes the 16:9 slot */}
        {(primaryYt || primaryVideo || primaryPhoto) && (
          <CountdownDisplay
            targetDate={effectiveTarget}
            now={now}
            startDate={moment.startDate}
            variant="card"
          />
        )}

        <div className="flex items-start gap-3">
          {/* Channel-style folder avatar */}
          <button
            type="button"
            onClick={() => onOpen(moment)}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-lg shadow-inner ring-1 ring-slate-200/80 dark:ring-white/15"
            style={{
              backgroundColor: folder ? `${folder.color}30` : 'rgba(99,102,241,0.2)',
            }}
          >
            {folder?.emoji || '✨'}
          </button>

          <div className="min-w-0 flex-1">
            <button
              type="button"
              onClick={() => onOpen(moment)}
              className="cursor-pointer text-left"
            >
              <h3 className="line-clamp-2 text-base font-bold leading-snug text-slate-900 hover:text-indigo-600 dark:text-white dark:hover:text-indigo-300">
                {moment.title}
              </h3>
            </button>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-semibold text-slate-700 dark:text-slate-300">
                {folder?.name || 'Unfiled'}
              </span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {formatReadableDate(effectiveTarget, moment.includeTime)}
              </span>
            </div>
            {moment.details && (
              <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                {moment.details}
              </p>
            )}
          </div>
        </div>

        {/* Footer badges + actions */}
        <div className="flex items-center justify-between gap-2 border-t border-slate-200/60 pt-2.5 dark:border-white/10">
          <div className="flex flex-wrap items-center gap-1.5">
            <StatusBadge breakdown={breakdown} />
            <RepeatBadge repeat={moment.repeat} />
            <ReminderBadge reminders={moment.reminders} />
            {moment.media.filter((m) => m.kind === 'image').length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-900/6 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300">
                <ImageIcon className="h-3 w-3" />
                {moment.media.filter((m) => m.kind === 'image').length}
              </span>
            )}
            {moment.media.filter((m) => m.kind === 'video').length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/12 px-2 py-0.5 text-[10px] font-semibold text-sky-700 dark:text-sky-300">
                <Film className="h-3 w-3" />
                {moment.media.filter((m) => m.kind === 'video').length}
              </span>
            )}
            {moment.links.length > 0 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/12 px-2 py-0.5 text-[10px] font-semibold text-indigo-700 dark:text-indigo-300">
                <ExternalLink className="h-3 w-3" />
                {moment.links.length}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onTogglePin(moment.id)}
              className={`cursor-pointer rounded-lg p-1.5 transition ${
                moment.pinned
                  ? 'bg-pink-500/15 text-pink-600 dark:text-pink-300'
                  : 'text-slate-400 hover:bg-slate-900/6 hover:text-slate-800 dark:hover:bg-white/10 dark:hover:text-white'
              }`}
              title={moment.pinned ? 'Unpin' : 'Pin'}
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
      </div>
    </motion.article>
  )
}
