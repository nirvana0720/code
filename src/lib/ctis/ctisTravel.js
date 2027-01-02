// 職責：CTIS「車程」——沒搭精舍車的人，出發時間＝抵寺時間往前推車程。
// 車程以分鐘存：每場活動存在 time_settings.default.travel_minutes；精舍的預設值存一份，新活動自動帶入。
// 只做換算，不連線、不碰畫面。

const MAX_MINUTES = 24 * 60 - 1

/** 整理成 0～1439 的整數分鐘；空白或看不懂 → null（＝還沒填） */
export function normMinutes(v) {
  if (v === null || v === undefined || String(v).trim() === '') return null
  const n = Number(v)
  return Number.isFinite(n) && n >= 0 && n <= MAX_MINUTES ? Math.round(n) : null
}

/** 「小時」「分」兩格 → 分鐘；兩格都空白 → null */
export function toMinutes(hours, minutes) {
  const h = String(hours ?? '').trim(), m = String(minutes ?? '').trim()
  if (!h && !m) return null
  const nh = Number(h || 0), nm = Number(m || 0)
  if (!Number.isInteger(nh) || !Number.isInteger(nm) || nh < 0 || nh > 23 || nm < 0 || nm > 59) return null
  return nh * 60 + nm
}

/** 白話：150 → '2 小時 30 分' */
export function minutesText(v) {
  const n = normMinutes(v)
  if (n === null) return ''
  const h = Math.floor(n / 60), m = n % 60
  return [h ? `${h} 小時` : '', m || !h ? `${m} 分` : ''].filter(Boolean).join(' ')
}

/** 抵寺 → 出發（往前推車程，會跨日）；缺日期、時間或車程 → 空白 */
export function departBefore({ date, time } = {}, travelMinutes) {
  const n = normMinutes(travelMinutes)
  const at = date && time ? Date.parse(`${date}T${time}:00Z`) : NaN
  if (n === null || Number.isNaN(at)) return { date: '', time: '' }
  const iso = new Date(at - n * 60000).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) }
}

/** 這場活動還沒填車程 → 帶入精舍的預設值；已填的不動 */
export function withTravelDefault(timeSettings, defaultMinutes) {
  if (normMinutes(timeSettings?.default?.travel_minutes) !== null) return timeSettings
  return { ...timeSettings, default: { ...timeSettings?.default, travel_minutes: normMinutes(defaultMinutes) } }
}
