// 職責單一：排車頁與匯出用的「提前出發／延後回程」自動判斷。
// 日期來源與領隊報到頁共用 checkinHelpers 的 findEarlyDate／findLateDate，兩邊結果才會一致；
// 只負責判斷與文字，不寫資料庫（報名日期改了，標示會跟著變）。

import { findEarlyDate, findLateDate } from './checkinHelpers'

// 跟活動日期差超過這個天數，多半是年份打錯（例：2017 打成 2027），標「請確認」而不當成提前／延後
export const SUSPICIOUS_DAYS = 30

const DAY_MS = 24 * 60 * 60 * 1000
const toUtc = s => Date.parse(`${s}T00:00:00Z`)
const monthDay = s => `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`
const word = direction => direction === 'up' ? '提前出發' : '延後回程'

// 單一報名者自己的狀態（不看同車的人）。沒有提前／延後 → null
// 回傳 { date, suspicious, label }；date 為 null 代表是後台手動標記、沒有日期
export function regTiming(reg, direction, event) {
  const isUp = direction === 'up'
  const base = (isUp ? event?.date_start : event?.date_end)?.slice(0, 10)
  const date = isUp ? findEarlyDate(reg?.answers, base) : findLateDate(reg?.answers, base)
  if (date) {
    const suspicious = Math.abs(toUtc(date) - toUtc(base)) > SUSPICIOUS_DAYS * DAY_MS
    if (suspicious) return { date, suspicious, label: `日期 ${date.replaceAll('-', '/')} 請確認` }
    return { date, suspicious, label: `${monthDay(date)} ${word(direction)}` }
  }
  const override = isUp ? reg?.pre_depart_override : reg?.late_return_override
  return override ? { date: null, suspicious: false, label: word(direction) } : null
}

// 整台小車的狀態：任一人提前／延後，整車一起算（同領隊報到頁的「同車繼承」）；
// manual＝師父手動勾選。都沒有 → null。回傳 { auto, label }
export function carTiming(members, direction, event, manual = false) {
  const hits = members.map(r => regTiming(r, direction, event)).filter(t => t && !t.suspicious)
  if (hits.length === 0) return manual ? { auto: false, label: word(direction) } : null
  const dates = [...new Set(hits.map(t => t.date).filter(Boolean))].sort().map(monthDay)
  return { auto: true, label: [dates.join('、'), word(direction)].filter(Boolean).join(' ') }
}

// 小車清單分區：提前／延後的在前、當天的在後；idx 保留原本順序，車號不會因分區改變。
// 沒有任何車提前／延後時只回傳一區且沒有標題，畫面跟原本一樣
// dates＝標題要寫的日期（例：'12/30'）；多日活動的當天日期看上方日期籤，這裡不重複寫
export function splitGroupsByTiming(groups, direction, event, manualMap = {}) {
  const rows = groups.map((g, idx) => ({ g, idx, timing: carTiming(g.allMembers, direction, event, !!manualMap[g.key]) }))
  const special = rows.filter(r => r.timing)
  if (special.length === 0) return [{ key: 'all', title: null, dates: '', rows }]
  const isUp = direction === 'up'
  const hits = special.flatMap(r => r.g.allMembers.map(m => regTiming(m, direction, event)))
  const specialDates = [...new Set(hits.filter(t => t?.date && !t.suspicious).map(t => t.date))].sort().map(monthDay).join('、')
  const eventDate = event?.multi_day_transport ? null : (isUp ? event?.date_start : event?.date_end)
  return [
    { key: 'special', title: isUp ? '🚀 提前出發' : '🕓 延後回程', dates: specialDates, rows: special },
    { key: 'normal', title: isUp ? '🚗 當天出發' : '🚗 當天回程', dates: eventDate ? monthDay(eventDate) : '', rows: rows.filter(r => !r.timing) },
  ].filter(s => s.rows.length > 0)
}
