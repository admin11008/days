import { Calculator, CalendarDays, Home, Menu, Plus } from 'lucide-react'
import type { ViewMode } from '../types'

interface MobileNavProps {
  viewMode: ViewMode
  onHome: () => void
  onCalendar: () => void
  onNew: () => void
  onCalculator: () => void
  onMenu: () => void
}

/** App-style bottom tab bar for phones & tablets */
export function MobileNav({ viewMode, onHome, onCalendar, onNew, onCalculator, onMenu }: MobileNavProps) {
  const item = (active: boolean) =>
    `flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 py-1.5 text-[10px] font-bold transition active:scale-95 ${
      active ? 'text-indigo-600 dark:text-indigo-300' : 'text-slate-500 dark:text-slate-400'
    }`

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.6rem,env(safe-area-inset-bottom))] lg:hidden">
      <div className="glass-panel-strong mx-auto flex max-w-xl items-center rounded-3xl px-2 py-1.5">
        <button type="button" onClick={onHome} className={item(viewMode !== 'calendar')}>
          <Home className="h-5 w-5" />
          Home
        </button>
        <button type="button" onClick={onCalendar} className={item(viewMode === 'calendar')}>
          <CalendarDays className="h-5 w-5" />
          Calendar
        </button>

        <div className="flex flex-1 justify-center">
          <button
            type="button"
            onClick={onNew}
            className="-mt-7 flex h-14 w-14 cursor-pointer items-center justify-center rounded-2xl bg-gradient-to-br from-emerald-500 via-sky-500 to-indigo-600 text-white shadow-xl shadow-indigo-500/40 ring-4 ring-white/70 transition active:scale-95 dark:ring-slate-900/80"
            aria-label="New moment"
          >
            <Plus className="h-7 w-7" />
          </button>
        </div>

        <button type="button" onClick={onCalculator} className={item(false)}>
          <Calculator className="h-5 w-5" />
          Calculate
        </button>
        <button type="button" onClick={onMenu} className={item(false)}>
          <Menu className="h-5 w-5" />
          Folders
        </button>
      </div>
    </nav>
  )
}
