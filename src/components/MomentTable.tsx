import { useMemo, useState } from 'react'
import {
  ArrowUpDown,
  Film,
  Image as ImageIcon,
  Link2,
  Pencil,
  Pin,
  Trash2,
} from 'lucide-react'
import { YouTubeIcon } from './Icons'
import type { Folder, MomentItem } from '../types'
import { calculateTimeDiff, formatReadableDate, getEffectiveTargetDate, pad2 } from '../lib/timeUtils'
import { RepeatBadge, StatusBadge } from './CountdownDisplay'

interface MomentTableProps {
  moments: MomentItem[]
  folders: Folder[]
  now: number
  onOpen: (moment: MomentItem) => void
  onEdit: (moment: MomentItem) => void
  onDelete: (moment: MomentItem) => void
  onTogglePin: (id: string) => void
}

type ColKey = 'title' | 'date' | 'diff' | 'folder'

export function MomentTable({
  moments,
  folders,
  now,
  onOpen,
  onEdit,
  onDelete,
  onTogglePin,
}: MomentTableProps) {
  const [sortCol, setSortCol] = useState<ColKey | null>(null)
  const [asc, setAsc] = useState(true)

  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f])), [folders])

  const handleSort = (col: ColKey) => {
    if (sortCol === col) setAsc((v) => !v)
    else {
      setSortCol(col)
      setAsc(true)
    }
  }

  const rows = useMemo(() => {
    if (!sortCol) return moments
    const copy = [...moments]
    copy.sort((a, b) => {
      let res = 0
      if (sortCol === 'title') res = a.title.localeCompare(b.title)
      else if (sortCol === 'date')
        res =
          new Date(getEffectiveTargetDate(a.targetDate, now, a.repeat)).getTime() -
          new Date(getEffectiveTargetDate(b.targetDate, now, b.repeat)).getTime()
      else if (sortCol === 'diff')
        res =
          Math.abs(new Date(getEffectiveTargetDate(a.targetDate, now, a.repeat)).getTime() - now) -
          Math.abs(new Date(getEffectiveTargetDate(b.targetDate, now, b.repeat)).getTime() - now)
      else if (sortCol === 'folder') {
        const fa = (a.folderId && folderMap.get(a.folderId)?.name) || 'zzz'
        const fb = (b.folderId && folderMap.get(b.folderId)?.name) || 'zzz'
        res = fa.localeCompare(fb)
      }
      return asc ? res : -res
    })
    return copy
  }, [moments, sortCol, asc, folderMap, now])

  const Th = ({ label, col }: { label: string; col?: ColKey }) => (
    <th className="px-4 py-3 text-left text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
      {col ? (
        <button
          type="button"
          onClick={() => handleSort(col)}
          className="inline-flex cursor-pointer items-center gap-1 transition hover:text-slate-900 dark:hover:text-white"
        >
          {label}
          <ArrowUpDown className="h-3 w-3 opacity-60" />
        </button>
      ) : (
        label
      )}
    </th>
  )

  return (
    <div className="glass-panel overflow-hidden rounded-3xl">
      <div
        className="overflow-x-auto"
        style={{ touchAction: 'pan-x pan-y', WebkitOverflowScrolling: 'touch' }}
      >
        <table className="w-full min-w-[960px] border-collapse">
          <thead className="border-b border-slate-200/70 bg-slate-900/3 dark:border-white/10 dark:bg-white/4">
            <tr>
              <Th label="Moment" col="title" />
              <Th label="Status" />
              <Th label="Days : Hrs : Min : Sec" col="diff" />
              <Th label="Target Date" col="date" />
              <Th label="Folder" col="folder" />
              <Th label="Media" />
              <th className="px-4 py-3 text-right text-[11px] font-bold tracking-wider text-slate-500 uppercase dark:text-slate-400">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200/50 dark:divide-white/8">
            {rows.map((m) => {
              const effectiveTarget = getEffectiveTargetDate(m.targetDate, now, m.repeat)
              const b = calculateTimeDiff(effectiveTarget, now, m.startDate)
              const folder = m.folderId ? folderMap.get(m.folderId) : undefined
              const photos = m.media.filter((x) => x.kind === 'image').length
              const videos = m.media.filter((x) => x.kind === 'video').length
              const yts = m.links.filter((x) => x.platform === 'youtube').length
              const links = m.links.filter((x) => x.platform !== 'youtube').length

              return (
                <tr
                  key={m.id}
                  onClick={() => onOpen(m)}
                  className="cursor-pointer transition hover:bg-slate-900/4 dark:hover:bg-white/6"
                >
                  <td className="px-4 py-3.5">
                    <div className="flex max-w-[260px] items-center gap-2">
                      {m.pinned && <Pin className="h-3.5 w-3.5 shrink-0 text-pink-500" />}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                          {m.title}
                        </p>
                        {m.details && (
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {m.details}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex flex-wrap items-center gap-1">
                      <StatusBadge breakdown={b} />
                      <RepeatBadge repeat={m.repeat} />
                    </div>
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    <span
                      className={`font-mono-num text-sm font-bold ${
                        b.status === 'future'
                          ? 'text-emerald-600 dark:text-emerald-300'
                          : 'text-amber-600 dark:text-amber-300'
                      }`}
                    >
                      {b.days.toLocaleString()}d : {pad2(b.hours)}h : {pad2(b.minutes)}m : {pad2(b.seconds)}s
                    </span>
                    <span className="ml-1.5 text-[10px] font-semibold text-slate-500 uppercase dark:text-slate-400">
                      {b.status === 'future' ? 'left' : 'ago'}
                    </span>
                  </td>
                  <td className="px-4 py-3.5 text-xs font-medium whitespace-nowrap text-slate-700 dark:text-slate-300">
                    {formatReadableDate(effectiveTarget, m.includeTime)}
                  </td>
                  <td className="px-4 py-3.5 whitespace-nowrap">
                    {folder ? (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap"
                        style={{ backgroundColor: `${folder.color}22`, color: folder.color }}
                      >
                        {folder.emoji} {folder.name}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3.5">
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      {photos > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <ImageIcon className="h-3.5 w-3.5" /> {photos}
                        </span>
                      )}
                      {videos > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-sky-500">
                          <Film className="h-3.5 w-3.5" /> {videos}
                        </span>
                      )}
                      {yts > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-red-500">
                          <YouTubeIcon className="h-3.5 w-3.5" /> {yts}
                        </span>
                      )}
                      {links > 0 && (
                        <span className="inline-flex items-center gap-0.5">
                          <Link2 className="h-3.5 w-3.5" /> {links}
                        </span>
                      )}
                      {photos + videos + yts + links === 0 && <span className="text-slate-400">—</span>}
                    </div>
                  </td>
                  <td
                    className="px-4 py-3.5 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onTogglePin(m.id)}
                        className={`cursor-pointer rounded-lg p-1.5 transition ${
                          m.pinned
                            ? 'bg-pink-500/15 text-pink-500'
                            : 'text-slate-400 hover:bg-slate-900/8 dark:hover:bg-white/10'
                        }`}
                        title="Pin"
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onEdit(m)}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-slate-900/8 hover:text-slate-900 dark:hover:bg-white/10 dark:hover:text-white"
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(m)}
                        className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/12 hover:text-rose-500"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
