// 職責：刷卡頁「我負責的班級」裡的一個職務＝（可收合時）摘要列＋活動卡清單。
// collapsible=false：跟原本一樣直接顯示標題與活動卡。
// collapsible=true：預設收合成一列大按鈕（標題＋每場活動一行摘要），點一下展開該職務的活動卡。
// 摘要文字來自 leaderView.js 的 roleSummaryLines；刷卡頁會載入這個檔，不可 import chart.js 或 components/dashboard/。
import { useState } from 'react'
import LeaderEventCard from './LeaderEventCard'
import { roleSummaryLines } from '../../lib/dashboard/leaderView'

function EventCards({ role, onToggle }) {
  if (role.cards.length === 0) {
    return <p className="text-kiosk-sm text-gray-500">目前沒有進行中的活動</p>
  }
  return role.cards.map((card, i) => (
    <LeaderEventCard key={card.eventId || i} card={card} isClassLeader={role.isClassLeader} onToggle={onToggle} />
  ))
}

export default function LeaderRoleSection({ role, collapsible = false, defaultOpen = false, onToggle }) {
  const [open, setOpen] = useState(defaultOpen)

  if (!collapsible) {
    return (
      <div className="space-y-3">
        <p className="text-kiosk-base font-semibold text-blue-800">{role.title}</p>
        <EventCards role={role} onToggle={onToggle} />
      </div>
    )
  }

  function toggle() {
    setOpen(o => !o)
    onToggle?.()
  }

  const lines = roleSummaryLines(role)
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        className="w-full min-h-[56px] text-left bg-white border border-blue-200 rounded-2xl px-4 py-3 active:scale-[0.99]"
      >
        <span className="flex items-center gap-2 text-kiosk-base font-bold text-blue-800">
          <span className="shrink-0 w-6 text-center">{open ? '▼' : '▶'}</span>
          <span className="min-w-0 truncate">{role.title}</span>
        </span>
        {!open && (
          <span className="block mt-1 pl-8 space-y-0.5">
            {lines.map(l => (
              <span key={l.key} className="flex items-baseline gap-3 text-kiosk-sm text-gray-600">
                {l.name && <span className="min-w-0 truncate">{l.name}</span>}
                <span className="shrink-0 text-gray-800">{l.text}</span>
              </span>
            ))}
          </span>
        )}
      </button>
      {open && <EventCards role={role} onToggle={onToggle} />}
    </div>
  )
}
