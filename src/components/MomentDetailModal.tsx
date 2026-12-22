import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  Calendar,
  Check,
  Copy,
  Files,
  Pencil,
  Pin,
  Trash2,
  X,
  Film,
  Image as ImageIcon,
  Globe,
} from 'lucide-react'
import { YouTubeIcon } from './Icons'
import type { Folder, MediaItem, MomentItem } from '../types'
import {
  calculateTimeDiff,
  formatReadableDate,
  formatSummaryLine,
  getEffectiveTargetDate,
} from '../lib/timeUtils'
import { CountdownDisplay, ReminderBadge, RepeatBadge, StatusBadge } from './CountdownDisplay'
import { EmbedLinkCard, UploadedMediaCard, useMomentCover } from './MediaEmbed'

interface MomentDetailModalProps {
  moment: MomentItem
  folders: Folder[]
  now: number
  onClose: () => void
  onEdit: (moment: MomentItem) => void
  onDelete: (moment: MomentItem) => void
  onDuplicate: (id: string) => void
  onTogglePin: (id: string) => void
  onMoveFolder: (id: string, folderId: string | null) => void
}

export function MomentDetailModal({
  moment,
  folders,
  now,
  onClose,
  onEdit,
  onDelete,
  onDuplicate,
  onTogglePin,
  onMoveFolder,
}: MomentDetailModalProps) {
  const cover = useMomentCover(moment)
  const effectiveTarget = getEffectiveTargetDate(moment.targetDate, now, moment.repeat)
  const b = calculateTimeDiff(effectiveTarget, now, moment.startDate)
  const folder = moment.folderId ? folders.find((f) => f.id === moment.folderId) : undefined
  const [copied, setCopied] = useState(false)
  const [lightbox, setLightbox] = useState<{ url: string; item: MediaItem } | null>(null)

  const handleCopy = async () => {
    const text = `${moment.title} — ${formatSummaryLine(b)} (${formatReadableDate(
      effectiveTarget,
      moment.includeTime,
    )})`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1800)
    } catch {
      // ignore
    }
  }

  const videoEmbeds = moment.links.filter((l) => l.platform === 'youtube' || l.platform === 'vimeo')
  const webLinks = moment.links.filter((l) => l.platform === 'link')
  const uploadedVideos = moment.media.filter((m) => m.kind === 'video')
  const uploadedPhotos = moment.media.filter((m) => m.kind === 'image')

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-3 backdrop-blur-md sm:p-6"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.97 }}
          className="glass-panel-strong flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-y-auto overscroll-contain rounded-3xl sm:overflow-hidden"
        >
          {/* Hero Header with Wallpaper Cover */}
          <div className="relative shrink-0 overflow-hidden px-5 py-6 sm:px-8 sm:py-8">
            {cover.type === 'image' ? (
              <div
                className="absolute inset-0 bg-cover bg-center"
                style={{ backgroundImage: `url("${cover.value}")` }}
              />
            ) : (
              <div className="absolute inset-0" style={{ background: cover.value }} />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/65 to-slate-950/92" />

            <div className="relative z-10 space-y-5">
              {/* Top actions */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge breakdown={b} onCover />
                  <RepeatBadge repeat={moment.repeat} onCover />
                  <ReminderBadge reminders={moment.reminders} onCover />
                  {folder && (
                    <span
                      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white ring-1 ring-white/25 backdrop-blur-md"
                      style={{ backgroundColor: `${folder.color}55` }}
                    >
                      {folder.emoji} {folder.name}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-white/15 px-2.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-white/25"
                    title="Copy live summary"
                  >
                    {copied ? <Check className="h-3.5 w-3.5 text-emerald-300" /> : <Copy className="h-3.5 w-3.5" />}
                    <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onTogglePin(moment.id)}
                    className={`cursor-pointer rounded-xl p-2 backdrop-blur-md transition ${
                      moment.pinned
                        ? 'bg-pink-500/45 text-white ring-1 ring-pink-300/50'
                        : 'bg-white/15 text-white hover:bg-white/25'
                    }`}
                    title={moment.pinned ? 'Unpin' : 'Pin'}
                  >
                    <Pin className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDuplicate(moment.id)}
                    className="cursor-pointer rounded-xl bg-white/15 p-2 text-white backdrop-blur-md transition hover:bg-white/25"
                    title="Duplicate"
                  >
                    <Files className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onEdit(moment)
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-white/20 px-3 py-1.5 text-xs font-bold text-white backdrop-blur-md transition hover:bg-white/30"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onDelete(moment)
                    }}
                    className="cursor-pointer rounded-xl bg-rose-500/35 p-2 text-white backdrop-blur-md transition hover:bg-rose-500/65"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="cursor-pointer rounded-xl bg-black/35 p-2 text-white backdrop-blur-md transition hover:bg-black/55"
                    aria-label="Close"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div>
                <h2 className="text-2xl font-extrabold tracking-tight text-white drop-shadow sm:text-4xl">
                  {moment.title}
                </h2>
                <p className="mt-1.5 inline-flex items-center gap-2 text-xs font-medium text-white/80 sm:text-sm">
                  <Calendar className="h-4 w-4 opacity-75" />
                  {formatReadableDate(effectiveTarget, moment.includeTime)}
                  <span>•</span>
                  <span>
                    {b.status === 'future'
                      ? 'Counting down live'
                      : b.status === 'past'
                        ? 'Counting up since'
                        : 'Happening right now!'}
                  </span>
                </p>
              </div>

              {/* Hero Live Ticker */}
              <CountdownDisplay targetDate={effectiveTarget} now={now} variant="hero" onCover />

              {/* Optional progress bar */}
              {b.progressPct !== null && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex justify-between text-xs font-semibold text-white/80">
                    <span>Started {formatReadableDate(moment.startDate!, false)}</span>
                    <span className="font-mono-num">{b.progressPct.toFixed(2)}% complete</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-white/20">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-400 via-sky-400 to-indigo-400 transition-all duration-700"
                      style={{ width: `${b.progressPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Scrollable Body */}
          <div className="space-y-6 p-5 sm:min-h-0 sm:flex-1 sm:overflow-y-auto sm:overscroll-contain sm:p-8">
            {/* Exact Breakdown Stats Grid */}
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                {
                  label: 'Calendar Breakdown',
                  value: `${b.years}y ${b.months}m ${b.remDays}d`,
                },
                { label: 'Total Weeks', value: b.totalWeeks.toLocaleString() },
                { label: 'Total Hours', value: b.totalHours.toLocaleString() },
                { label: 'Total Seconds', value: b.totalSeconds.toLocaleString() },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-2xl border border-slate-200/70 bg-slate-900/4 p-3.5 dark:border-white/10 dark:bg-white/5"
                >
                  <p className="text-[10px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                    {stat.label}
                  </p>
                  <p className="font-mono-num mt-1 text-base font-bold text-slate-900 dark:text-white">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            {/* Notes + Move Folder */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_220px]">
              <div className="rounded-2xl border border-slate-200/70 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
                <h3 className="mb-2 text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  Details &amp; Notes
                </h3>
                {moment.details ? (
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-200">
                    {moment.details}
                  </p>
                ) : (
                  <p className="text-sm italic text-slate-400">
                    No notes added yet. Click Edit to write details.
                  </p>
                )}
                {moment.tags.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {moment.tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full bg-indigo-500/12 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200/70 bg-white/60 p-4 dark:border-white/10 dark:bg-white/5">
                <label className="mb-2 block text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  Move to Folder
                </label>
                <select
                  value={moment.folderId ?? ''}
                  onChange={(e) => onMoveFolder(moment.id, e.target.value || null)}
                  className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2 text-xs font-semibold text-slate-900 outline-none dark:border-white/15 dark:bg-white/10 dark:text-white"
                >
                  <option value="" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                    Unfiled
                  </option>
                  {folders.map((f) => (
                    <option
                      key={f.id}
                      value={f.id}
                      className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white"
                    >
                      {f.emoji} {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* YouTube / Vimeo Embedded Videos */}
            {videoEmbeds.length > 0 && (
              <section className="space-y-3">
                <h3 className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  <YouTubeIcon className="h-4 w-4 text-red-500" />
                  Embedded Videos ({videoEmbeds.length})
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {videoEmbeds.map((link) => (
                    <EmbedLinkCard key={link.id} link={link} />
                  ))}
                </div>
              </section>
            )}

            {/* Uploaded Videos */}
            {uploadedVideos.length > 0 && (
              <section className="space-y-3">
                <h3 className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  <Film className="h-4 w-4 text-sky-500" />
                  Uploaded Videos ({uploadedVideos.length})
                </h3>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {uploadedVideos.map((item) => (
                    <UploadedMediaCard key={item.id} item={item} />
                  ))}
                </div>
              </section>
            )}

            {/* Uploaded Photos Gallery */}
            {uploadedPhotos.length > 0 && (
              <section className="space-y-3">
                <h3 className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  <ImageIcon className="h-4 w-4 text-emerald-500" />
                  Photos ({uploadedPhotos.length})
                </h3>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {uploadedPhotos.map((item) => (
                    <UploadedMediaCard
                      key={item.id}
                      item={item}
                      onOpenLightbox={(url, it) => setLightbox({ url, item: it })}
                    />
                  ))}
                </div>
              </section>
            )}

            {/* Web Links */}
            {webLinks.length > 0 && (
              <section className="space-y-3">
                <h3 className="inline-flex items-center gap-2 text-xs font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                  <Globe className="h-4 w-4 text-indigo-500" />
                  Saved Links ({webLinks.length})
                </h3>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {webLinks.map((link) => (
                    <EmbedLinkCard key={link.id} link={link} />
                  ))}
                </div>
              </section>
            )}
          </div>
        </motion.div>
      </div>

      {/* Photo Lightbox */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/92 p-4 backdrop-blur-md"
          onClick={() => setLightbox(null)}
        >
          <button
            type="button"
            onClick={() => setLightbox(null)}
            className="absolute top-4 right-4 cursor-pointer rounded-full bg-white/15 p-2.5 text-white hover:bg-white/25"
            aria-label="Close lightbox"
          >
            <X className="h-5 w-5" />
          </button>
          <img
            src={lightbox.url}
            alt={lightbox.item.name}
            className="max-h-[88vh] max-w-[92vw] rounded-2xl object-contain shadow-2xl"
          />
        </div>
      )}
    </>
  )
}
