// 職責：綜合看板統計的統一出口（純函式，不連線 Supabase）。
// 後台推動看板、分享看板、刷卡頁幹部區共用同一份算法；各函式依職責放在：
//   dates.js（台北日期）、summary.js（數字卡）、timeline.js（時間軸）、
//   classTable.js（各班參與表）、leader.js（刷卡頁卡片）。
// 輸入格式＝資料庫 dashboard_event_data() 回傳（見 sql/rpc_dashboard.sql）。
import {
  filterBySession, wholeCancels, composition, volunteerStats, weeklyNew,
  deadlineInfo, openStartDate, projection, cancelStats,
} from './summary.js'
import { buildTimeline, buildDailyNew, alignCompare } from './timeline.js'
import { buildClassTable, crossClassCount } from './classTable.js'
import { buildLeaderCard } from './leader.js'
import { toTaipeiDate } from './dates.js'

export {
  filterBySession, wholeCancels, composition, volunteerStats, weeklyNew,
  deadlineInfo, openStartDate, projection, cancelStats,
  buildTimeline, buildDailyNew, alignCompare,
  buildClassTable, crossClassCount,
  buildLeaderCard,
}
export { toTaipeiDate, addDays, diffDays, dateRange, formatMonthDay, weekdayZh } from './dates.js'

/**
 * 一次算出看板畫面需要的所有統計。
 * data：dashboard_event_data()（＋admin 的 cross_class／compare，或 public 的 cross_class_counts／compare）
 * options：{ sessionId, today }
 */
export function summarizeDashboard(data, { sessionId = null, today = new Date() } = {}) {
  const view = filterBySession(data, sessionId) || {}
  const event = view.event || {}
  const rows = view.rows || []
  const netCancels = view.net_cancels || []
  const t = toTaipeiDate(today)
  const start = openStartDate(rows, event)
  const timeline = buildTimeline(rows, netCancels, start, t)
  const dates = timeline.points.map(p => p.date)
  return {
    total: rows.length,
    target: event.target_count || null,
    remaining: event.target_count ? Math.max(0, event.target_count - rows.length) : null,
    weekly: weeklyNew(rows, t),
    volunteer: volunteerStats(rows, event.volunteer_ratio, event.has_identity_field),
    projection: projection(rows, event, t),
    deadline: deadlineInfo(event, t),
    cancels: cancelStats(netCancels, t),
    composition: composition(rows),
    timeline,
    dailyNew: buildDailyNew(rows, start, t),
    compare: alignCompare(data?.compare, event.date_start, dates),
    classTable: buildClassTable(rows, netCancels, view.roster, data?.cross_class || null),
    cross: crossClassCount(rows),
  }
}

/**
 * 匯出統計用的資料（exportStats.js 再寫成 Excel）。
 * 回傳 { summary: [[項目, 值]…], classRows: [[班級, 組別, 在籍, 報名, 參與率, 取消, 義工]…],
 *        sessions: [{ label, summary, classRows }]（多場次才有） }
 */
export function buildExportRows(data, { today = new Date() } = {}) {
  const pct = r => (r === null || r === undefined ? '' : `${Math.round(r * 100)}%`)
  const one = sessionId => {
    const s = summarizeDashboard(data, { sessionId, today })
    const summary = [
      ['有效報名', s.total],
      ['目標人數', s.target ?? '未設定'],
      ['取消（未再報名）', s.cancels.total],
      ['義工', s.volunteer.volunteers ?? ''],
      ['應有義工', s.volunteer.required ?? ''],
      ['在籍學員', s.composition.member],
      ['親友代報', s.composition.viaHost],
      ['非在籍學員', s.composition.nonMember],
      ['訪客', s.composition.guest],
    ]
    const classRows = []
    for (const c of s.classTable.classes) {
      classRows.push([c.className, '', c.roster, c.registered, pct(c.rate), c.cancels, c.volunteers])
      for (const g of c.groups) {
        classRows.push([c.className, g.groupName, g.roster, g.registered, pct(g.rate), g.cancels, g.volunteers])
      }
    }
    classRows.push(['非在籍／訪客', '', '', s.classTable.other.registered, '', s.classTable.other.cancels, s.classTable.other.volunteers])
    if (s.classTable.unmatched.cancels) {
      classRows.push(['無法分班（早期紀錄）', '', '', '', '', s.classTable.unmatched.cancels, ''])
    }
    return { summary, classRows }
  }
  const all = one(null)
  const sessions = data?.event?.multi_session
    ? (data.sessions || []).map(s => ({ label: `${s.date || ''} ${s.name || ''}`.trim(), ...one(s.session_id) }))
    : []
  return { ...all, sessions }
}
