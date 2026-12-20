import { useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Calendar,
  Film,
  Image as ImageIcon,
  Link2,
  Pin,
  Plus,
  Sparkles,
  Trash2,
  Upload,
  X,
  Globe,
  Check,
  Tag,
} from 'lucide-react'
import { YouTubeIcon } from './Icons'
import type { EmbedLink, Folder, MediaItem, MomentItem } from '../types'
import {
  parseEmbedLink,
  toDateOnlyLocalValue,
  toDateTimeLocalValue,
  formatFileSize,
} from '../lib/timeUtils'
import { saveMediaBlob } from '../lib/mediaDb'
import { CARD_COVER_GRADIENTS } from '../lib/wallpapers'
import { CountdownDisplay } from './CountdownDisplay'
import { useResolvedMediaUrl } from './MediaEmbed'

interface MomentEditorModalProps {
  initial?: MomentItem | null
  defaultFolderId?: string | null
  presetTargetDate?: string
  presetTitle?: string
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
  folders,
  now,
  onSave,
  onQuickCreateFolder,
  onClose,
}: MomentEditorModalProps) {
  const defaultFuture = () => {
    const d = new Date()
    d.setDate(d.getDate() + 14)
    d.setHours(9, 0, 0, 0)
    return d.toISOString()
  }

  const [title, setTitle] = useState(initial?.title ?? presetTitle ?? '')
  const [details, setDetails] = useState(initial?.details ?? '')
  const [includeTime, setIncludeTime] = useState(initial?.includeTime ?? true)
  const [targetInput, setTargetInput] = useState(() => {
    const iso = initial?.targetDate ?? presetTargetDate ?? defaultFuture()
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

  // Add link inputs
  const [newLinkUrl, setNewLinkUrl] = useState('')
  const [newLinkTitle, setNewLinkTitle] = useState('')
  const [linkError, setLinkError] = useState<string | null>(null)

  // Quick folder creation
  const [quickFolderName, setQuickFolderName] = useState('')
  const [showQuickFolder, setShowQuickFolder] = useState(false)

  // File upload state
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const computedTargetIso = (() => {
    if (!targetInput) return new Date().toISOString()
    const d = new Date(includeTime ? targetInput : `${targetInput}T00:00:00`)
    return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString()
  })()

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return
    setUploading(true)
    try {
      const added: MediaItem[] = []
      for (const file of Array.from(files)) {
        const isVideo = file.type.startsWith('video/')
        const isImage = file.type.startsWith('image/')
        if (!isVideo && !isImage) continue
        const key = `media_${crypto.randomUUID()}`
        await saveMediaBlob(key, file)
        added.push({
          id: crypto.randomUUID(),
          kind: isVideo ? 'video' : 'image',
          name: file.name,
          mimeType: file.type,
          size: file.size,
          storageKey: key,
          createdAt: Date.now(),
        })
      }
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
        className="glass-panel-strong flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-3xl"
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
        <form onSubmit={handleSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
          {/* Live calculation preview banner */}
          <div className="rounded-2xl bg-gradient-to-r from-indigo-600/90 via-purple-600/90 to-emerald-600/85 p-4 text-white shadow-lg">
            <p className="mb-2 text-[11px] font-bold tracking-widest text-white/80 uppercase">
              Live Preview
            </p>
            <CountdownDisplay targetDate={computedTargetIso} now={now} variant="card" onCover />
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
              <input
                type={includeTime ? 'datetime-local' : 'date'}
                required
                value={targetInput}
                onChange={(e) => setTargetInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2.5 text-sm font-medium text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 dark:border-white/15 dark:bg-white/8 dark:text-white"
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

          {/* Optional progress bar start date + Pin */}
          <div className="grid grid-cols-1 items-end gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">
                Optional Start Date (for progress bar)
              </label>
              <input
                type="date"
                value={startInput}
                onChange={(e) => setStartInput(e.target.value)}
                className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3 py-2 text-sm text-slate-900 outline-none dark:border-white/15 dark:bg-white/8 dark:text-white"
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
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => void handleFiles(e.target.files)}
              />
            </div>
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
                  setCustomCoverUrl(e.target.value)
                  if (e.target.value.trim()) setCover(`url:${e.target.value.trim()}`)
                }}
                placeholder="Or paste custom cover image URL..."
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
