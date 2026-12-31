import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Bell,
  Calendar,
  Film,
  Image as ImageIcon,
  Link2,
  Pin,
  Plus,
  Repeat,
  Sparkles,
  Trash2,
  Upload,
  X,
  Globe,
  Check,
  Tag,
} from 'lucide-react'
import { YouTubeIcon } from './Icons'
import type {
  EmbedLink,
  Folder,
  MediaItem,
  MomentItem,
  ReminderOffset,
  RepeatCustomUnit,
  RepeatFrequency,
  RepeatRule,
} from '../types'
import {
  formatReminderLabel,
  formatReminderShort,
  REMINDER_PRESETS,
  sanitizeReminders,
} from '../lib/notifications'
import {
  formatRepeatLabel,
  getEffectiveTargetDate,
  parseEmbedLink,
  toDateOnlyLocalValue,
  toDateTimeLocalValue,
  formatFileSize,
} from '../lib/timeUtils'
import { saveMediaBlob, uploadMediaToCloud, MAX_CLOUD_VIDEO_BYTES } from '../lib/mediaDb'
import {
  createSafeMediaStorageKey,
  sanitizeHttpUrl,
  validateMediaUpload,
} from '../lib/security'
import { useAuth } from '../contexts/AuthContext'
import { CARD_COVER_GRADIENTS } from '../lib/wallpapers'
import { CountdownDisplay } from './CountdownDisplay'
import { useResolvedMediaUrl } from './MediaEmbed'
import { DateTimePicker } from './DateTimePicker'

interface MomentEditorModalProps {
  initial?: MomentItem | null
  defaultFolderId?: string | null
  presetTargetDate?: string
  presetTitle?: string
  defaultReminderMinutes?: number[]
  folders: Folder[]
  now: number
  onSave: (data: Omit<MomentItem, 'id' | 'createdAt' | 'updatedAt'>, existingId?: string) => void
  onQuickCreateFolder: (name: string) => Folder
  onClose: () => void
}

function MediaPreviewChip({
  item,
  isCover,
  onSetCover,
  onRemove,
}: {
  item: MediaItem
  isCover: boolean
  onSetCover: () => void
  onRemove: () => void
}) {
  const url = useResolvedMediaUrl(item)
  return (
    <div className="group relative flex items-center gap-2.5 overflow-hidden rounded-xl border border-slate-200/80 bg-white/70 p-2 dark:border-white/10 dark:bg-white/6">
      <div className="relative h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-slate-900">
        {url ? (
          item.kind === 'video' ? (
            <video src={url} className="h-full w-full object-cover" muted />
          ) : (
            <img src={url} alt={item.name} className="h-full w-full object-cover" />
          )
        ) : (
          <div className="flex h-full w-full items-center justify-center text-white/60">
            {item.kind === 'video' ? <Film className="h-4 w-4" /> : <ImageIcon className="h-4 w-4" />}
          </div>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">{item.name}</p>
        <p className="text-[10px] text-slate-500 uppercase dark:text-slate-400">
          {item.kind} • {formatFileSize(item.size)}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {item.kind === 'image' && (
          <button
            type="button"
            onClick={onSetCover}
            className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold transition ${
              isCover
                ? 'bg-emerald-500 text-white'
                : 'bg-slate-200/80 text-slate-700 hover:bg-indigo-500 hover:text-white dark:bg-white/10 dark:text-slate-200'
            }`}
          >
            {isCover ? 'Cover ✓' : 'Use Cover'}
          </button>
        )}
        <button
          type="button"
          onClick={onRemove}
          className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
          title="Remove"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  )
}

export function MomentEditorModal({
  initial,
  defaultFolderId = null,
  presetTargetDate,
  presetTitle,
  defaultReminderMinutes = [],
  folders,
  now,
  onSave,
  onQuickCreateFolder,
  onClose,
}: MomentEditorModalProps) {
  const defaultPresent = () => {
    const d = new Date()
    d.setSeconds(0, 0)
    return d.toISOString()
  }

  const [title, setTitle] = useState(initial?.title ?? presetTitle ?? '')
  const [details, setDetails] = useState(initial?.details ?? '')
  const [includeTime, setIncludeTime] = useState(initial?.includeTime ?? true)
  const [targetInput, setTargetInput] = useState(() => {
    const iso = initial?.targetDate ?? presetTargetDate ?? defaultPresent()
    return (initial?.includeTime ?? true) ? toDateTimeLocalValue(iso) : toDateOnlyLocalValue(iso)
  })
  const [startInput, setStartInput] = useState(() =>
    initial?.startDate ? toDateOnlyLocalValue(initial.startDate) : '',
  )
  const [folderId, setFolderId] = useState<string | null>(
    initial ? initial.folderId : defaultFolderId && defaultFolderId !== '__none__' ? defaultFolderId : null,
  )
  const [pinned, setPinned] = useState(initial?.pinned ?? false)
  const [cover, setCover] = useState<string>(initial?.cover ?? 'aurora-night')
  const [customCoverUrl, setCustomCoverUrl] = useState(
    initial?.cover?.startsWith('url:') ? initial.cover.slice(4) : '',
  )
  const [media, setMedia] = useState<MediaItem[]>(initial?.media ?? [])
  const [links, setLinks] = useState<EmbedLink[]>(initial?.links ?? [])
  const [tagsInput, setTagsInput] = useState((initial?.tags ?? []).join(', '))

  // Repeat / recurrence state
  const [repeatFreq, setRepeatFreq] = useState<RepeatFrequency>(initial?.repeat?.frequency ?? 'none')
  const [repeatInterval, setRepeatInterval] = useState<number>(initial?.repeat?.interval ?? 1)
  const [repeatUnit, setRepeatUnit] = useState<RepeatCustomUnit>(initial?.repeat?.unit ?? 'day')
  const [repeatWeekdays, setRepeatWeekdays] = useState<number[]>(initial?.repeat?.weekdays ?? [])

  // Reminders state
  const [reminders, setReminders] = useState<ReminderOffset[]>(() => {
    if (initial) return sanitizeReminders(initial.reminders)
    return sanitizeReminders(
      defaultReminderMinutes.map((mins) => ({ id: `rem_${mins}`, minutesBefore: mins })),
    )
  })
  const [customRemVal, setCustomRemVal] = useState(10)
  const [customRemUnit, setCustomRemUnit] = useState<'min' | 'hour' | 'day'>('min')

  const toggleReminderPreset = (minutesBefore: number) => {
    setReminders((prev) => {
      if (prev.some((r) => r.minutesBefore === minutesBefore)) {
        return prev.filter((r) => r.minutesBefore !== minutesBefore)
      }
      return sanitizeReminders([...prev, { id: `rem_${minutesBefore}`, minutesBefore }])
    })
  }

  const addCustomReminder = () => {
    const mult = customRemUnit === 'day' ? 1440 : customRemUnit === 'hour' ? 60 : 1
    const mins = Math.max(1, Math.min(43200, Math.round((Number(customRemVal) || 1) * mult)))
    setReminders((prev) => sanitizeReminders([...prev, { id: `rem_${mins}`, minutesBefore: mins }]))
  }

  // Add link inputs
  const [newLinkUrl, setNewLinkUrl] = useState('')
  const [newLinkTitle, setNewLinkTitle] = useState('')
  const [linkError, setLinkError] = useState<string | null>(null)

  // Quick folder creation
  const [quickFolderName, setQuickFolderName] = useState('')
  const [showQuickFolder, setShowQuickFolder] = useState(false)

  // File upload state
  const { user } = useAuth()
  const cloudUid = user && !user.isLocalDemo && user.provider !== 'guest' ? user.uid : null
  const [uploading, setUploading] = useState(false)
  const [uploadNote, setUploadNote] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const computedTargetIso = (() => {
    if (!targetInput) return new Date().toISOString()
    const d = new Date(includeTime ? targetInput : `${targetInput}T00:00:00`)
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
  })()

  const computedRepeat: RepeatRule | null =
    repeatFreq === 'none'
      ? null
      : repeatFreq === 'custom'
        ? {
            frequency: 'custom',
            interval: Math.max(1, Math.min(365, Math.floor(repeatInterval) || 1)),
            unit: repeatUnit,
            ...(repeatUnit === 'week' && repeatWeekdays.length > 0
              ? { weekdays: [...repeatWeekdays].sort((a, b) => a - b) }
              : {}),
          }
        : { frequency: repeatFreq }

  const previewTargetIso = getEffectiveTargetDate(computedTargetIso, now, computedRepeat)
  const repeatLabel = formatRepeatLabel(computedRepeat)

  const toggleRepeatWeekday = (dayIdx: number) => {
    setRepeatWeekdays((prev) =>
      prev.includes(dayIdx) ? prev.filter((d) => d !== dayIdx) : [...prev, dayIdx],
    )
  }

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    setUploadNote(null)
    try {
      const added: MediaItem[] = []
      const rejected: string[] = []
      let localOnlyCount = 0
      for (const file of Array.from(files).slice(0, 20)) {
        const validation = validateMediaUpload(file)
        if (!validation.ok) {
          rejected.push(validation.reason)
          continue
        }
        const { kind, safeName, mimeType } = validation
        const key = createSafeMediaStorageKey()
        const createdAt = Date.now()
        await saveMediaBlob(key, file)

        let localOnly = false
        if (cloudUid) {
          if (kind === 'video' && file.size > MAX_CLOUD_VIDEO_BYTES) {
            localOnly = true
            localOnlyCount += 1
          } else {
            const ok = await uploadMediaToCloud(cloudUid, key, file, {
              id: key,
              kind,
              name: safeName,
              mimeType,
              size: file.size,
              createdAt,
            })
            if (!ok) {
              localOnly = true
              localOnlyCount += 1
            }
          }
        }

        added.push({
          id: crypto.randomUUID(),
          kind,
          name: safeName,
          mimeType,
          size: file.size,
          storageKey: key,
          ...(localOnly ? { localOnly: true } : {}),
          createdAt,
        })
      }
      const notes: string[] = []
      if (rejected.length > 0) notes.push(rejected[0])
      if (localOnlyCount > 0) {
        notes.push(
          `${localOnlyCount} large video(s) saved on this device only. For cross-device video, paste a YouTube link below.`,
        )
      }
      if (notes.length > 0) setUploadNote(notes.join(' '))
      if (added.length > 0) {
        setMedia((prev) => [...prev, ...added])
        // Automatically offer the first uploaded photo as cover if currently on default gradient
        const firstImg = added.find((a) => a.kind === 'image')
        if (firstImg && !initial?.cover && cover === 'aurora-night') {
          setCover(`media:${firstImg.id}`)
        }
      }
    } finally {
      setUploading(false)
    }
  }

  const handleAddLink = () => {
    setLinkError(null)
    const parsed = parseEmbedLink(newLinkUrl, newLinkTitle)
    if (!parsed) {
      setLinkError('Please enter a valid URL (YouTube, Vimeo, or any web link).')
      return
    }
    setLinks((prev) => [...prev, parsed])
    // If YouTube link added and no custom photo cover yet, offer thumbnail as cover
    if (parsed.platform === 'youtube' && parsed.thumbnailUrl && !media.some((m) => m.kind === 'image')) {
      setCover(`embed:${parsed.id}`)
    }
    setNewLinkUrl('')
    setNewLinkTitle('')
  }

  const handleToggleIncludeTime = (next: boolean) => {
    setIncludeTime(next)
    if (next) {
      setTargetInput(toDateTimeLocalValue(computedTargetIso))
    } else {
      setTargetInput(toDateOnlyLocalValue(computedTargetIso))
    }
  }

  const handleCreateQuickFolder = () => {
    if (!quickFolderName.trim()) return
    const created = onQuickCreateFolder(quickFolderName.trim())
    setFolderId(created.id)
    setQuickFolderName('')
    setShowQuickFolder(false)
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) return
    const startIso = startInput ? new Date(`${startInput}T00:00:00`).toISOString() : undefined
    const tags = tagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)

    onSave(
      {
        title: title.trim(),
        details: details.trim(),
        targetDate: computedTargetIso,
        includeTime,
        startDate: startIso,
        repeat: computedRepeat,
        reminders: sanitizeReminders(reminders),
        folderId,
        pinned,
        cover,
        media,
        links,
        tags,
      },
      initial?.id,
    )
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3 backdrop-blur-sm sm:p-5"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97 }}
        className="glass-panel-strong flex max-h-[90dvh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200/70 px-5 py-4 sm:px-6 dark:border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-indigo-600 text-white shadow">
              <Sparkles className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {initial ? 'Edit Moment' : 'Create New Moment'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add any past or future date, photos, videos, YouTube embeds &amp; notes
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl p-2 text-slate-500 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:bg-white/10"
            aria-label="Close modal"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
          {/* Live calculation preview banner */}
          <div className="rounded-2xl bg-gradient-to-r from-indigo-600/90 via-purple-600/90 to-emerald-600/85 p-4 text-white shadow-lg">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="text-[11px] font-bold tracking-widest text-white/80 uppercase">
                Live Preview
              </p>
              {repeatLabel && (
                <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-0.5 text-[10px] font-bold text-white backdrop-blur-sm">
                  <Repeat className="h-3 w-3" />
                  {repeatLabel}
                </span>
              )}
            </div>
            <CountdownDisplay targetDate={previewTargetIso} now={now} variant="card" onCover />
          </div>

          {/* Title */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Dream Trip to Japan, Birthday, App Launch Day..."
              className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/8 dark:text-white"
            />
          </div>

          {/* Date + Time + Folder */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <Calendar className="h-3.5 w-3.5 text-indigo-500" />
                  Target Date {includeTime ? '& Time' : ''} *
                </label>
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={includeTime}
                    onChange={(e) => handleToggleIncludeTime(e.target.checked)}
                    className="accent-indigo-600"
                  />
                  Include time
                </label>
              </div>
              <DateTimePicker
                value={targetInput}
                onChange={setTargetInput}
                includeTime={includeTime}
                placeholder={includeTime ? 'Pick date & time...' : 'Pick date...'}
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  Folder
                </label>
                <button
                  type="button"
                  onClick={() => setShowQuickFolder((v) => !v)}
                  className="cursor-pointer text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-300"
                >
                  + Quick folder
                </button>
              </div>
              {showQuickFolder ? (
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={quickFolderName}
                    onChange={(e) => setQuickFolderName(e.target.value)}
                    placeholder="Folder name..."
                    className="flex-1 rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2 text-sm text-slate-900 outline-none dark:border-white/15 dark:bg-white/8 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={handleCreateQuickFolder}
                    className="cursor-pointer rounded-xl bg-indigo-600 px-3 py-2 text-xs font-bold text-white"
                  >
                    Add
                  </button>
                </div>
              ) : (
                <select
                  value={folderId ?? ''}
                  onChange={(e) => setFolderId(e.target.value || null)}
                  className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/8 dark:text-white"
                >
                  <option value="" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                    No Folder (Unfiled)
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
              )}
            </div>
          </div>

          {/* Repeat / Recurrence */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200/70 bg-slate-900/3 p-3.5 dark:border-white/10 dark:bg-white/4">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Repeat className="h-3.5 w-3.5 text-sky-500" />
                Repeat
              </label>
              {repeatLabel && (
                <span className="text-[11px] font-semibold text-sky-600 dark:text-sky-300">
                  {repeatLabel}
                </span>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'none', label: 'Never' },
                  { id: 'hourly', label: 'Hour' },
                  { id: 'daily', label: 'Day' },
                  { id: 'weekdays', label: 'Weekday' },
                  { id: 'weekly', label: 'Week' },
                  { id: 'monthly', label: 'Month' },
                  { id: 'yearly', label: 'Year' },
                  { id: 'custom', label: 'Custom' },
                ] as Array<{ id: RepeatFrequency; label: string }>
              ).map((opt) => {
                const active = repeatFreq === opt.id
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setRepeatFreq(opt.id)}
                    className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-gradient-to-r from-sky-500 to-indigo-600 text-white shadow-sm'
                        : 'bg-white/75 text-slate-700 ring-1 ring-slate-300/70 hover:bg-white dark:bg-white/8 dark:text-slate-200 dark:ring-white/15 dark:hover:bg-white/15'
                    }`}
                  >
                    {opt.label}
                  </button>
                )
              })}
            </div>

            {repeatFreq === 'custom' && (
              <div className="space-y-3 border-t border-slate-200/70 pt-3 dark:border-white/10">
                <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
                  <span>Every</span>
                  <input
                    type="number"
                    min={1}
                    max={365}
                    value={repeatInterval}
                    onChange={(e) =>
                      setRepeatInterval(Math.max(1, Math.min(365, Math.floor(Number(e.target.value) || 1))))
                    }
                    className="font-mono-num w-16 rounded-xl border border-slate-300/80 bg-white/90 px-2.5 py-1.5 text-center text-xs font-bold text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/10 dark:text-white"
                    aria-label="Repeat interval"
                  />
                  <select
                    value={repeatUnit}
                    onChange={(e) => setRepeatUnit(e.target.value as RepeatCustomUnit)}
                    className="rounded-xl border border-slate-300/80 bg-white/90 px-3 py-1.5 text-xs font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/10 dark:text-white"
                    aria-label="Repeat unit"
                  >
                    <option value="hour" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                      {repeatInterval === 1 ? 'Hour' : 'Hours'}
                    </option>
                    <option value="day" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                      {repeatInterval === 1 ? 'Day' : 'Days'}
                    </option>
                    <option value="week" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                      {repeatInterval === 1 ? 'Week' : 'Weeks'}
                    </option>
                    <option value="month" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                      {repeatInterval === 1 ? 'Month' : 'Months'}
                    </option>
                    <option value="year" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                      {repeatInterval === 1 ? 'Year' : 'Years'}
                    </option>
                  </select>
                </div>

                {repeatUnit === 'week' && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      On days (optional):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((dLabel, idx) => {
                        const selected = repeatWeekdays.includes(idx)
                        return (
                          <button
                            key={dLabel}
                            type="button"
                            onClick={() => toggleRepeatWeekday(idx)}
                            className={`cursor-pointer rounded-xl px-2.5 py-1.5 text-[11px] font-bold transition ${
                              selected
                                ? 'bg-indigo-600 text-white shadow-sm'
                                : 'bg-white/75 text-slate-600 ring-1 ring-slate-300/70 hover:bg-white dark:bg-white/8 dark:text-slate-300 dark:ring-white/15'
                            }`}
                          >
                            {dLabel}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Reminders & Lock-Screen Alerts */}
          <div className="space-y-2.5 rounded-2xl border border-slate-200/70 bg-slate-900/3 p-3.5 dark:border-white/10 dark:bg-white/4">
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
                <Bell className="h-3.5 w-3.5 text-violet-500" />
                Reminders
              </label>
              <span className="text-[11px] font-semibold text-violet-600 dark:text-violet-300">
                {reminders.length === 0
                  ? 'Off'
                  : `${reminders.length} alert${reminders.length === 1 ? '' : 's'} set`}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {REMINDER_PRESETS.filter((p) => [0, 5, 10, 15, 30, 60, 1440, 10080].includes(p.minutesBefore)).map(
                (opt) => {
                  const active = reminders.some((r) => r.minutesBefore === opt.minutesBefore)
                  return (
                    <button
                      key={opt.minutesBefore}
                      type="button"
                      onClick={() => toggleReminderPreset(opt.minutesBefore)}
                      className={`cursor-pointer rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                        active
                          ? 'bg-gradient-to-r from-violet-500 to-indigo-600 text-white shadow-sm'
                          : 'bg-white/75 text-slate-700 ring-1 ring-slate-300/70 hover:bg-white dark:bg-white/8 dark:text-slate-200 dark:ring-white/15 dark:hover:bg-white/15'
                      }`}
                    >
                      {opt.short}
                    </button>
                  )
                },
              )}
            </div>

            {/* Custom reminder adder */}
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2.5 text-xs font-semibold text-slate-700 dark:border-white/10 dark:text-slate-200">
              <span>Custom:</span>
              <input
                type="number"
                min={1}
                max={999}
                value={customRemVal}
                onChange={(e) => setCustomRemVal(Math.max(1, Math.min(999, Math.floor(Number(e.target.value) || 1))))}
                className="font-mono-num w-16 rounded-xl border border-slate-300/80 bg-white/90 px-2 py-1 text-center text-xs font-bold text-slate-900 outline-none focus:border-violet-500 dark:border-white/15 dark:bg-white/10 dark:text-white"
                aria-label="Custom reminder amount"
              />
              <select
                value={customRemUnit}
                onChange={(e) => setCustomRemUnit(e.target.value as 'min' | 'hour' | 'day')}
                className="rounded-xl border border-slate-300/80 bg-white/90 px-2.5 py-1 text-xs font-semibold text-slate-900 outline-none focus:border-violet-500 dark:border-white/15 dark:bg-white/10 dark:text-white"
                aria-label="Custom reminder unit"
              >
                <option value="min" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                  Min before
                </option>
                <option value="hour" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                  Hours before
                </option>
                <option value="day" className="bg-white text-slate-900 dark:bg-slate-900 dark:text-white">
                  Days before
                </option>
              </select>
              <button
                type="button"
                onClick={addCustomReminder}
                className="inline-flex cursor-pointer items-center gap-1 rounded-xl bg-violet-600 px-3 py-1.5 text-xs font-bold text-white transition hover:bg-violet-500"
              >
                <Plus className="h-3 w-3" />
                Add
              </button>
            </div>

            {reminders.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {reminders.map((r) => (
                  <span
                    key={r.id}
                    className="inline-flex items-center gap-1 rounded-full bg-violet-500/15 px-2.5 py-1 text-[11px] font-semibold text-violet-700 ring-1 ring-violet-500/25 dark:text-violet-200"
                    title={formatReminderLabel(r.minutesBefore)}
                  >
                    <Bell className="h-3 w-3" />
                    {formatReminderShort(r.minutesBefore)}
                    <button
                      type="button"
                      onClick={() => setReminders((prev) => prev.filter((x) => x.minutesBefore !== r.minutesBefore))}
                      className="ml-0.5 cursor-pointer rounded-full p-0.5 hover:bg-violet-500/25"
                      aria-label={`Remove ${formatReminderLabel(r.minutesBefore)}`}
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Optional progress bar start date + Pin */}
          <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">
                Optional Start Date (for progress bar)
              </label>
              <DateTimePicker
                value={startInput}
                onChange={setStartInput}
                includeTime={false}
                allowClear
                placeholder="Optional start date..."
              />
            </div>

            <button
              type="button"
              onClick={() => setPinned((v) => !v)}
              className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                pinned
                  ? 'border-pink-500/40 bg-pink-500/15 text-pink-600 dark:text-pink-300'
                  : 'border-slate-300/80 bg-white/60 text-slate-600 dark:border-white/15 dark:bg-white/6 dark:text-slate-300'
              }`}
            >
              <Pin className="h-3.5 w-3.5" />
              {pinned ? 'Pinned to Top' : 'Pin this Moment'}
            </button>
          </div>

          {/* Details / Notes */}
          <div>
            <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Details &amp; Notes
            </label>
            <textarea
              rows={3}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="Write your memories, plans, checklist, or story..."
              className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3.5 py-2.5 text-sm leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/8 dark:text-white"
            />
          </div>

          {/* Photo & Video Upload */}
          <div className="space-y-2.5">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Upload className="h-3.5 w-3.5 text-sky-500" />
              Upload Photos or Videos (Saved locally in browser)
            </label>
            <div
              onDragOver={(e) => {
                e.preventDefault()
                setDragOver(true)
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault()
                setDragOver(false)
                void handleFiles(e.dataTransfer.files)
              }}
              onClick={() => fileInputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-5 text-center transition ${
                dragOver
                  ? 'border-indigo-500 bg-indigo-500/10'
                  : 'border-slate-300/90 bg-slate-900/3 hover:border-indigo-400 hover:bg-indigo-500/5 dark:border-white/15 dark:bg-white/4'
              }`}
            >
              <Upload className="mb-1.5 h-6 w-6 text-indigo-500" />
              <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {uploading ? 'Saving media...' : 'Drop photos or videos here, or click to browse'}
              </p>
              <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                PNG, JPG, GIF, WebP, MP4, WebM, MOV
              </p>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/gif,image/webp,image/avif,image/heic,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => void handleFiles(e.target.files)}
              />
            </div>
            {uploadNote && (
              <p className="rounded-xl bg-amber-500/12 px-3 py-2 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                {uploadNote}
              </p>
            )}
            {media.length > 0 && (
              <div className="space-y-2">
                {media.map((item) => (
                  <MediaPreviewChip
                    key={item.id}
                    item={item}
                    isCover={cover === `media:${item.id}`}
                    onSetCover={() => setCover(`media:${item.id}`)}
                    onRemove={() => setMedia((prev) => prev.filter((m) => m.id !== item.id))}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Embed Links & YouTube Videos */}
          <div className="space-y-2.5">
            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <YouTubeIcon className="h-3.5 w-3.5 text-red-500" />
              Embed YouTube, Vimeo, or Web Links
            </label>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1.4fr_1fr_auto]">
              <input
                type="text"
                value={newLinkUrl}
                onChange={(e) => setNewLinkUrl(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddLink()
                  }
                }}
                placeholder="Paste YouTube URL or any link..."
                className="rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/8 dark:text-white"
              />
              <input
                type="text"
                value={newLinkTitle}
                onChange={(e) => setNewLinkTitle(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    handleAddLink()
                  }
                }}
                placeholder="Optional label / title"
                className="rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/8 dark:text-white"
              />
              <button
                type="button"
                onClick={handleAddLink}
                className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-indigo-600 dark:bg-white dark:text-slate-900 dark:hover:bg-indigo-400 dark:hover:text-white"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
            {linkError && <p className="text-xs font-medium text-rose-500">{linkError}</p>}

            {links.length > 0 && (
              <div className="space-y-2">
                {links.map((l) => (
                  <div
                    key={l.id}
                    className="flex items-center gap-2.5 rounded-xl border border-slate-200/80 bg-white/70 p-2 dark:border-white/10 dark:bg-white/6"
                  >
                    <div className="flex h-10 w-14 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-900">
                      {l.platform === 'youtube' && l.thumbnailUrl ? (
                        <img src={l.thumbnailUrl} alt={l.title} className="h-full w-full object-cover" />
                      ) : l.platform === 'youtube' ? (
                        <YouTubeIcon className="h-4 w-4 text-red-500" />
                      ) : (
                        <Globe className="h-4 w-4 text-sky-400" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                        {l.title}
                      </p>
                      <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                        {l.platform.toUpperCase()} • {l.url}
                      </p>
                    </div>
                    {l.thumbnailUrl && l.platform === 'youtube' && (
                      <button
                        type="button"
                        onClick={() => setCover(`embed:${l.id}`)}
                        className={`cursor-pointer rounded-lg px-2 py-1 text-[10px] font-bold transition ${
                          cover === `embed:${l.id}`
                            ? 'bg-emerald-500 text-white'
                            : 'bg-slate-200/80 text-slate-700 hover:bg-indigo-500 hover:text-white dark:bg-white/10 dark:text-slate-200'
                        }`}
                      >
                        {cover === `embed:${l.id}` ? 'Cover ✓' : 'Use Cover'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setLinks((prev) => prev.filter((x) => x.id !== l.id))}
                      className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card Wallpaper / Cover */}
          <div className="space-y-2.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
              Card Wallpaper / Background Style
            </label>
            <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
              {CARD_COVER_GRADIENTS.map((g) => {
                const selected = cover === g.id
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setCover(g.id)
                      setCustomCoverUrl('')
                    }}
                    className={`relative h-10 cursor-pointer overflow-hidden rounded-xl transition ${
                      selected ? 'ring-2 ring-indigo-500 ring-offset-2 ring-offset-transparent' : 'opacity-80 hover:opacity-100'
                    }`}
                    style={{ background: g.style }}
                    title={g.label}
                  >
                    {selected && (
                      <Check className="absolute inset-0 m-auto h-4 w-4 text-white drop-shadow" />
                    )}
                  </button>
                )
              })}
            </div>
            <div className="flex items-center gap-2">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
              <input
                type="text"
                value={customCoverUrl}
                onChange={(e) => {
                  const val = e.target.value
                  setCustomCoverUrl(val)
                  const safe = sanitizeHttpUrl(val)
                  if (safe && !/["'\\)\s]/.test(safe)) {
                    setCover(`url:${safe}`)
                  }
                }}
                placeholder="Or paste custom https:// cover image URL..."
                className="flex-1 rounded-xl border border-slate-300/80 bg-white/80 px-3 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/8 dark:text-white"
              />
            </div>
          </div>

          {/* Tags */}
          <div>
            <label className="mb-1.5 inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
              <Tag className="h-3.5 w-3.5 text-purple-500" />
              Tags (comma separated)
            </label>
            <input
              type="text"
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="travel, birthday, family, 2027"
              className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/8 dark:text-white"
            />
          </div>

          {/* Sticky Footer Submit */}
          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200/70 pt-4 dark:border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cursor-pointer rounded-xl bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-600 px-6 py-2.5 text-sm font-bold text-white shadow-lg shadow-indigo-500/25 transition hover:brightness-110"
            >
              {initial ? 'Save Changes' : 'Create Moment'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  )
}
