// CTIS 匯出：② 活動時間設定的日期跟活動日期差太多時的黃色警告（②、③ 都會顯示）。只提醒，不擋儲存與匯出。
import { farFromEventDates } from '../../lib/ctis/ctisDateCheck'

export default function CtisDateWarning({ timeSettings, event }) {
  const items = farFromEventDates(timeSettings, event)
  if (items.length === 0) return null
  const range = [...new Set([event.date_start, event.date_end].filter(Boolean))].join(' ～ ')
  return (
    <div role="status" className="bg-yellow-50 border border-yellow-300 rounded-xl px-4 py-3 text-base text-yellow-900">
      <p className="font-medium">⚠️ 「② 活動時間設定」的日期跟活動日期差太多，請確認年份、月份有沒有選錯</p>
      <p className="mt-1">活動日期：{range}</p>
      <ul className="mt-1 list-disc pl-6">
        {items.map(i => <li key={i.label}>{i.label}：{i.date}（{i.days < 0 ? '早' : '晚'} {Math.abs(i.days)} 天）</li>)}
      </ul>
    </div>
  )
}
