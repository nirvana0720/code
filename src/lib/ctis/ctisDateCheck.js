// 職責：② 活動時間設定的日期檢查——跟活動日期差太多（多半是年份或月份選錯）時，回傳要提醒的項目。
// 只判斷，不連線、不改資料；畫面見 src/components/ctis/CtisDateWarning.jsx。
import { TIME_SETTING_LABELS, normDate, withDefaultTimeSettings } from './ctisTimes'

/** 早於活動開始日、或晚於活動結束日超過幾天才提醒（提前上山、延後下山通常只差幾天） */
export const MAX_DAYS_APART = 7

const dayNo = d => Date.parse(`${d}T00:00:00Z`) / 86400000

/**
 * @returns {Array<{ label: string, date: string, days: number }>} days：負數＝早幾天，正數＝晚幾天；沒問題回空陣列
 */
export function farFromEventDates(timeSettings, event) {
  const start = normDate(event?.date_start)
  const end = normDate(event?.date_end) || start
  if (!start) return []
  const s = withDefaultTimeSettings(timeSettings)
  const out = []
  for (const [group, prefix, label] of TIME_SETTING_LABELS) {
    const date = normDate(s[group][`${prefix}_date`])
    if (!date) continue
    const early = dayNo(date) - dayNo(start)
    const late = dayNo(date) - dayNo(end)
    const days = early < 0 ? early : late > 0 ? late : 0
    if (Math.abs(days) > MAX_DAYS_APART) out.push({ label: `${label}日期`, date, days })
  }
  return out
}
