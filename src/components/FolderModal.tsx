import { useState } from 'react'
import { motion } from 'framer-motion'
import { FolderPlus, X, Check } from 'lucide-react'
import type { Folder } from '../types'
import { FOLDER_COLORS, FOLDER_EMOJIS } from '../lib/seedData'

interface FolderModalProps {
  initial?: Folder | null
  onSave: (data: Omit<Folder, 'id' | 'createdAt'>, existingId?: string) => void
  onClose: () => void
}

export function FolderModal({ initial, onSave, onClose }: FolderModalProps) {
  const [name, setName] = useState(initial?.name ?? '')
  const [emoji, setEmoji] = useState(initial?.emoji ?? '✨')
  const [color, setColor] = useState(initial?.color ?? FOLDER_COLORS[2])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    onSave({ name: name.trim(), emoji, color }, initial?.id)
    onClose()
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <motion.form
        initial={{ opacity: 0, scale: 0.95, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        onSubmit={handleSubmit}
        className="glass-panel-strong w-full max-w-md space-y-5 rounded-3xl p-6"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-2xl text-xl shadow"
              style={{ backgroundColor: `${color}35` }}
            >
              {emoji}
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900 dark:text-white">
                {initial ? 'Edit Folder' : 'New Folder'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Organize your moments beautifully
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl p-2 text-slate-400 hover:bg-slate-200/70 dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div>
          <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">
            Folder Name *
          </label>
          <input
            type="text"
            required
            autoFocus
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Birthdays, Work, Movies, Family..."
            className="w-full rounded-xl border border-slate-300/80 bg-white/80 px-3.5 py-2.5 text-sm font-semibold text-slate-900 outline-none focus:border-indigo-500 dark:border-white/15 dark:bg-white/8 dark:text-white"
          />
        </div>

        <div>
          <label className="mb-2 block text-xs font-bold text-slate-700 dark:text-slate-200">
            Icon / Emoji
          </label>
          <div className="grid grid-cols-10 gap-1.5">
            {FOLDER_EMOJIS.map((em) => (
              <button
                key={em}
                type="button"
                onClick={() => setEmoji(em)}
                className={`flex h-9 cursor-pointer items-center justify-center rounded-xl text-lg transition ${
                  emoji === em
                    ? 'scale-110 bg-indigo-500/20 ring-2 ring-indigo-500'
                    : 'bg-slate-900/5 hover:bg-slate-900/10 dark:bg-white/6 dark:hover:bg-white/12'
                }`}
              >
                {em}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="mb-2 block text-xs font-bold text-slate-700 dark:text-slate-200">
            Accent Color
          </label>
          <div className="flex flex-wrap gap-2">
            {FOLDER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setColor(c)}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full shadow transition hover:scale-110"
                style={{ backgroundColor: c }}
              >
                {color === c && <Check className="h-4 w-4 text-white drop-shadow" />}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-500 via-sky-500 to-indigo-600 px-5 py-2 text-sm font-bold text-white shadow-lg"
          >
            <FolderPlus className="h-4 w-4" />
            {initial ? 'Save Folder' : 'Create Folder'}
          </button>
        </div>
      </motion.form>
    </div>
  )
}
