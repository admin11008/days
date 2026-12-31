import { useEffect, useState } from 'react'
import { ExternalLink, Film, Globe, Image as ImageIcon, Play } from 'lucide-react'
import { YouTubeIcon } from './Icons'
import type { EmbedLink, MediaItem, MomentItem } from '../types'
import { getMediaBlobUrl, subscribeCloudMedia } from '../lib/mediaDb'
import { useAuth } from '../contexts/AuthContext'
import { CARD_COVER_GRADIENTS } from '../lib/wallpapers'
import { formatFileSize } from '../lib/timeUtils'
import { sanitizeCssImageUrl, sanitizeHttpUrl } from '../lib/security'

/** Hook that resolves a MediaItem from remoteUrl, local IndexedDB, or live Firestore cloud media */
export function useResolvedMediaState(item?: MediaItem | null): {
  url: string | null
  status: 'idle' | 'loading' | 'ready' | 'missing'
} {
  const { user } = useAuth()
  const cloudUid = user && !user.isLocalDemo && user.provider !== 'guest' ? user.uid : null

  const [state, setState] = useState<{
    url: string | null
    status: 'idle' | 'loading' | 'ready' | 'missing'
  }>(() => {
    if (!item) return { url: null, status: 'idle' }
    if (item.remoteUrl) return { url: item.remoteUrl, status: 'ready' }
    if (item.storageKey) return { url: null, status: 'loading' }
    return { url: null, status: 'missing' }
  })

  useEffect(() => {
    let active = true
    let unsubCloud: (() => void) | null = null

    if (!item) {
      setState({ url: null, status: 'idle' })
      return
    }
    if (item.remoteUrl) {
      setState({ url: item.remoteUrl, status: 'ready' })
      return
    }
    if (!item.storageKey) {
      setState({ url: null, status: 'missing' })
      return
    }

    setState({ url: null, status: 'loading' })
    const storageKey = item.storageKey

    getMediaBlobUrl(storageKey).then((resolved) => {
      if (!active) return
      if (resolved) {
        setState({ url: resolved, status: 'ready' })
        return
      }
      // Not in local IndexedDB — listen in real time to Firestore cloud media so phone uploads appear on PC instantly
      if (cloudUid && !item.localOnly) {
        unsubCloud = subscribeCloudMedia(cloudUid, storageKey, (cloudUrl) => {
          if (!active) return
          if (cloudUrl) {
            setState({ url: cloudUrl, status: 'ready' })
          } else {
            setState({ url: null, status: 'missing' })
          }
        })
      } else {
        setState({ url: null, status: 'missing' })
      }
    })

    return () => {
      active = false
      if (unsubCloud) unsubCloud()
    }
  }, [item?.id, item?.storageKey, item?.remoteUrl, item?.localOnly, cloudUid])

  return state
}

/** Hook to resolve an uploaded MediaItem's URL */
export function useResolvedMediaUrl(item?: MediaItem | null): string | null {
  return useResolvedMediaState(item).url
}

/** Resolves a moment's card cover to either an image URL or CSS gradient string */
export function useMomentCover(moment: MomentItem): {
  type: 'image' | 'gradient'
  value: string
} {
  const coverSpec = moment.cover

  // Determine target media item if needed
  let mediaTarget: MediaItem | null = null
  if (coverSpec?.startsWith('media:')) {
    const id = coverSpec.slice(6)
    mediaTarget = moment.media.find((m) => m.id === id && m.kind === 'image') || null
  } else if (!coverSpec) {
    mediaTarget = moment.media.find((m) => m.kind === 'image') || null
  }

  const resolvedMediaUrl = useResolvedMediaUrl(mediaTarget)

  if (coverSpec?.startsWith('url:')) {
    const safeUrl = sanitizeCssImageUrl(coverSpec.slice(4))
    if (safeUrl) return { type: 'image', value: safeUrl }
  }
  if (coverSpec?.startsWith('embed:')) {
    const id = coverSpec.slice(6)
    const embed = moment.links.find((l) => l.id === id && l.thumbnailUrl)
    const safeThumb = sanitizeCssImageUrl(embed?.thumbnailUrl)
    if (safeThumb) {
      return { type: 'image', value: safeThumb }
    }
  }
  if (coverSpec?.startsWith('media:') && resolvedMediaUrl) {
    return { type: 'image', value: resolvedMediaUrl }
  }

  // Preset gradient cover
  if (coverSpec) {
    const found = CARD_COVER_GRADIENTS.find((g) => g.id === coverSpec)
    if (found) return { type: 'gradient', value: found.style }
  }

  // Auto fallback: first uploaded photo -> first YouTube thumbnail -> gradient
  if (resolvedMediaUrl) {
    return { type: 'image', value: resolvedMediaUrl }
  }
  const ytThumb = moment.links.find((l) => l.platform === 'youtube' && l.thumbnailUrl)?.thumbnailUrl
  if (ytThumb) {
    return { type: 'image', value: ytThumb }
  }

  // Deterministic gradient based on moment id
  let hash = 0
  for (let i = 0; i < moment.id.length; i++) hash = (hash * 31 + moment.id.charCodeAt(i)) >>> 0
  const fallback = CARD_COVER_GRADIENTS[hash % CARD_COVER_GRADIENTS.length]
  return { type: 'gradient', value: fallback.style }
}

/** YouTube-style video/embed card with click-to-play inline iframe */
export function EmbedLinkCard({
  link,
  autoplayOnMount = false,
  compact = false,
}: {
  link: EmbedLink
  autoplayOnMount?: boolean
  compact?: boolean
}) {
  const [playing, setPlaying] = useState(autoplayOnMount)
  const safeHref = sanitizeHttpUrl(link.url) || '#'
  const safeEmbedId =
    typeof link.embedId === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(link.embedId)
      ? link.embedId
      : null

  if (link.platform === 'youtube' && safeEmbedId) {
    const embedSrc = `https://www.youtube-nocookie.com/embed/${safeEmbedId}?rel=0&modestbranding=1${
      playing ? '&autoplay=1' : ''
    }`
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-black/90 shadow-lg dark:border-white/10">
        <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
          {playing ? (
            <iframe
              src={embedSrc}
              title={link.title}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
            />
          ) : (
            <button
              type="button"
              onClick={() => setPlaying(true)}
              className="group relative h-full w-full cursor-pointer text-left"
              aria-label={`Play ${link.title}`}
            >
              <img
                src={link.thumbnailUrl || `https://img.youtube.com/vi/${link.embedId}/hqdefault.jpg`}
                alt={link.title}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                loading="lazy"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-black/15" />
              <div className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-md bg-red-600 px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase shadow">
                <YouTubeIcon className="h-3 w-3" />
                YouTube
              </div>
              <div className="absolute inset-0 flex items-center justify-center">
                <span className="flex h-14 w-20 items-center justify-center rounded-2xl bg-red-600/95 text-white shadow-2xl transition-all duration-200 group-hover:scale-110 group-hover:bg-red-500">
                  <Play className="ml-0.5 h-7 w-7 fill-white" />
                </span>
              </div>
              {!compact && (
                <div className="absolute right-3 bottom-3 left-3 flex items-center justify-between gap-2">
                  <span className="truncate text-sm font-semibold text-white drop-shadow">
                    {link.title}
                  </span>
                </div>
              )}
            </button>
          )}
        </div>
        {!compact && (
          <div className="flex items-center justify-between gap-3 bg-slate-950/95 px-3.5 py-2.5 text-white">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-red-600/20 text-red-400">
                <YouTubeIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-white">{link.title}</p>
                <p className="truncate text-[11px] text-slate-400">youtube.com • Embedded Video</p>
              </div>
            </div>
            <a
              href={safeHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white transition hover:bg-white/20"
            >
              Open <ExternalLink className="h-3 w-3" />
            </a>
          </div>
        )}
      </div>
    )
  }

  if (link.platform === 'vimeo' && safeEmbedId && /^\d+$/.test(safeEmbedId)) {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-black shadow-lg dark:border-white/10">
        <div className="aspect-video w-full">
          <iframe
            src={`https://player.vimeo.com/video/${safeEmbedId}`}
            title={link.title}
            className="h-full w-full border-0"
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
          />
        </div>
        <div className="flex items-center justify-between gap-2 bg-slate-950 px-3.5 py-2 text-white">
          <span className="truncate text-sm font-medium">{link.title}</span>
          <a
            href={safeHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs text-sky-400 hover:underline"
          >
            Vimeo <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    )
  }

  // Generic rich link card
  return (
    <a
      href={safeHref}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white/65 p-3 transition hover:-translate-y-0.5 hover:border-indigo-400/50 hover:bg-white/90 dark:border-white/10 dark:bg-white/5 dark:hover:bg-white/10"
    >
      <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 ring-1 ring-slate-200/80 dark:bg-slate-800 dark:ring-white/10">
        {link.thumbnailUrl ? (
          <img
            src={link.thumbnailUrl}
            alt=""
            className="h-6 w-6 object-contain"
            onError={(e) => {
              ;(e.currentTarget as HTMLImageElement).style.display = 'none'
            }}
          />
        ) : (
          <Globe className="h-5 w-5 text-slate-400" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-indigo-600 dark:text-white dark:group-hover:text-indigo-300">
          {link.title}
        </p>
        <p className="truncate text-xs text-slate-500 dark:text-slate-400">{link.url}</p>
      </div>
      <ExternalLink className="h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-indigo-500" />
    </a>
  )
}

/** Uploaded photo or video rendered cleanly in YouTube-style frame */
export function UploadedMediaCard({
  item,
  onOpenLightbox,
}: {
  item: MediaItem
  onOpenLightbox?: (url: string, item: MediaItem) => void
}) {
  const { url, status } = useResolvedMediaState(item)

  if (!url) {
    if (status === 'loading') {
      return (
        <div className="flex aspect-video items-center justify-center rounded-2xl bg-slate-200/60 text-xs text-slate-500 dark:bg-white/5 dark:text-slate-400">
          Loading media...
        </div>
      )
    }
    return (
      <div className="flex aspect-video flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-slate-300/70 bg-slate-200/50 px-4 text-center dark:border-white/15 dark:bg-white/5">
        {item.kind === 'video' ? (
          <Film className="h-6 w-6 text-slate-400" />
        ) : (
          <ImageIcon className="h-6 w-6 text-slate-400" />
        )}
        <p className="max-w-full truncate text-xs font-semibold text-slate-700 dark:text-slate-200">
          {item.name}
        </p>
        <p className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
          {item.kind === 'video' && item.size > 620_000
            ? 'Large video saved on original device only. Add a YouTube link to play everywhere.'
            : 'Open Day on the device where this was uploaded to sync it to PC.'}
        </p>
      </div>
    )
  }

  if (item.kind === 'video') {
    return (
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-black shadow-lg dark:border-white/10">
        <div className="relative aspect-video w-full bg-black">
          <video src={url} controls playsInline preload="metadata" className="h-full w-full object-contain" />
        </div>
        <div className="flex items-center justify-between gap-2 bg-slate-950/95 px-3.5 py-2 text-xs text-slate-300">
          <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-white">
            <Film className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span className="truncate">{item.name}</span>
          </span>
          <span className="shrink-0 text-slate-400">{formatFileSize(item.size)}</span>
        </div>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={() => onOpenLightbox?.(url, item)}
      className="group relative block aspect-video w-full cursor-pointer overflow-hidden rounded-2xl border border-slate-200/80 bg-slate-900 shadow-md dark:border-white/10"
    >
      <img
        src={url}
        alt={item.name}
        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/75 via-black/30 to-transparent px-3 py-2 text-[11px] text-white opacity-90 transition group-hover:opacity-100">
        <span className="inline-flex min-w-0 items-center gap-1 font-medium">
          <ImageIcon className="h-3 w-3 shrink-0" />
          <span className="truncate">{item.name}</span>
        </span>
        <span className="shrink-0 text-white/75">{formatFileSize(item.size)}</span>
      </div>
    </button>
  )
}
