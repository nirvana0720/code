// 職責：CTIS 時間欄位計算——抵寺／離寺／出發／護持日時、用齋。
// 規則（技術規格 §3.4）：
// - 抵寺／離寺：有填 arrive_time／leave_time（datetime）的人用自己的；搭精舍車（去程／回程分開看）用 shuttle；其他人用 default。
// - 出發：去程搭精舍車用 shuttle.depart；其他人空白。
// - 護持起／迄：身分別為義工才填，等於抵寺／離寺。
// - 用齋：該欄日期＋餐時間介於抵寺與離寺之間（含等於）→ '1'。
// - 日期一律 YYYY-MM-DD（西元）、時間 HH:mm。

import { DEFAULT_MEAL_TIMES, defaultTimeSettings } from '../../config/ctisRules'

const pad2 = n => String(n).padStart(2, '0')

/** 日期字串統一成 YYYY-MM-DD（接受 2027/1/5、2027-01-05、2027-01-05T09:30） */
export function normDate(s) {
  const m = /^\s*(\d{4})\s*[\/\-.]\s*(\d{1,2})\s*[\/\-.]\s*(\d{1,2})/.exec(String(s ?? ''))
  return m ? `${m[1]}-${pad2(m[2])}-${pad2(m[3])}` : ''
}

/** 時間字串統一成 HH:mm（接受 9:30、09:30:00） */
export function normTime(s) {
  const m = /^\s*(\d{1,2})\s*[:：]\s*(\d{2})/.exec(String(s ?? ''))
  if (!m || +m[1] > 23 || +m[2] > 59) return ''
  return `${pad2(m[1])}:${m[2]}`
}

/** 拆 datetime 答案：'2027-01-15T09:30' / '2027-01-15 09:30' → { date, time } */
export function splitDateTime(s) {
  const str = String(s ?? '').trim()
  if (!str) return { date: '', time: '' }
  const date = normDate(str)
  const rest = str.replace(/^\s*\d{4}\s*[\/\-.]\s*\d{1,2}\s*[\/\-.]\s*\d{1,2}\s*[T ]?\s*/, '')
  return { date, time: date ? normTime(rest) : normTime(str) }
}

/** 補齊 time_settings 缺的部分（舊設定或空物件也能用） */
export function withDefaultTimeSettings(ts) {
  const d = defaultTimeSettings()
  const s = ts || {}
  return {
    meals: { ...d.meals, ...(s.meals || {}) },
    shuttle: { ...d.shuttle, ...(s.shuttle || {}) },
    default: { ...d.default, ...(s.default || {}) },
  }
}

const stamp = (date, time) => (date && time ? `${date} ${time}` : '')

/**
 * 計算一個人的時間欄位
 * @param {object} reg 報名（讀 answers.arrive_time／leave_time）
 * @param {{ timeSettings?:object, upKind?:'large'|'small'|null, downKind?:'large'|'small'|null, isVolunteer?:boolean }} ctx
 */
export function computeTimes(reg, { timeSettings, upKind = null, downKind = null, isVolunteer = false } = {}) {
  const ts = withDefaultTimeSettings(timeSettings)
  const ans = reg?.answers || {}
  const own = { arrive: splitDateTime(ans.arrive_time), leave: splitDateTime(ans.leave_time) }

  let arrive
  if (own.arrive.date || own.arrive.time) arrive = own.arrive
  else if (upKind === 'large') arrive = { date: normDate(ts.shuttle.arrive_date), time: normTime(ts.shuttle.arrive_time) }
  else arrive = { date: normDate(ts.default.arrive_date), time: normTime(ts.default.arrive_time) }

  let leave
  if (own.leave.date || own.leave.time) leave = own.leave
  else if (downKind === 'large') leave = { date: normDate(ts.shuttle.leave_date), time: normTime(ts.shuttle.leave_time) }
  else leave = { date: normDate(ts.default.leave_date), time: normTime(ts.default.leave_time) }

  const depart = upKind === 'large'
    ? { date: normDate(ts.shuttle.depart_date), time: normTime(ts.shuttle.depart_time) }
    : { date: '', time: '' }

  const serve = isVolunteer ? { start: arrive, end: leave } : { start: { date: '', time: '' }, end: { date: '', time: '' } }

  return {
    arrive_date: arrive.date, arrive_time: arrive.time,
    leave_date: leave.date, leave_time: leave.time,
    depart_date: depart.date, depart_time: depart.time,
    serve_start_date: serve.start.date, serve_start_time: serve.start.time,
    serve_end_date: serve.end.date, serve_end_time: serve.end.time,
  }
}

/**
 * 用齋：這一餐在不在抵寺～離寺之間（含等於）
 * @param {string} date 該欄日期（YYYY-MM-DD）
 * @param {'breakfast'|'lunch'|'dinner'} meal
 * @param {object} times computeTimes 的結果
 * @param {object} timeSettings
 * @returns {'1'|''}
 */
export function mealFlag(date, meal, times, timeSettings) {
  const ts = withDefaultTimeSettings(timeSettings)
  const mealTime = normTime(ts.meals[meal] || DEFAULT_MEAL_TIMES[meal])
  const at = stamp(normDate(date), mealTime)
  const from = stamp(times?.arrive_date, times?.arrive_time)
  const to = stamp(times?.leave_date, times?.leave_time)
  if (!at || !from || !to) return ''
  return from <= at && at <= to ? '1' : ''
}
