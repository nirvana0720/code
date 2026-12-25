// 姓名旁的「🚀 12/30 提前出發」「🕓 1/2 延後回程」標籤（只看本人填的日期）
// 由排車頁用 TripTimingContext.Provider 提供 { event, direction }，用法同 CarChangeTag
import { createContext, useContext } from 'react'
import { regTiming } from '../../lib/tripTiming'

export const TripTimingContext = createContext(null)

export const timingClass = direction => direction === 'up'
  ? 'text-teal-700 bg-teal-100 border-teal-200'
  : 'text-amber-700 bg-amber-100 border-amber-200'
export const timingIcon = direction => direction === 'up' ? '🚀' : '🕓'

export default function TripTimingTag({ reg }) {
  const ctx = useContext(TripTimingContext)
  const timing = ctx ? regTiming(reg, ctx.direction, ctx.event) : null
  if (!timing) return null
  return (
    <span
      className={`text-xs border rounded px-1.5 shrink-0 ${timing.suspicious ? 'text-red-700 bg-red-100 border-red-300' : timingClass(ctx.direction)}`}
      title={timing.suspicious ? '跟活動日期差太多，可能是年份打錯，請到報名名單確認' : undefined}
    >
      {timing.suspicious ? '⚠️' : timingIcon(ctx.direction)} {timing.label}
    </span>
  )
}
