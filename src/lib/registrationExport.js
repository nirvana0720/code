// 職責：報名名單匯出 Excel（一般活動／多場次全部／單一場次）。欄位內容沿用原本的 CSV，改成有格式的 xlsx。
import { sessionFieldsForPeriod } from './registrationHelpers'
import { getDisplayName, formatFieldValue, formatSessionTabLabel, resolveSessionAns } from './eventDetailHelpers'
import { getSeat, hasAnySeat } from './seat'
import { dataSheet } from './styledXlsx/table'
import { downloadXlsx } from './styledXlsx/writer'
import { formatDateTime, nameInTwoLines, safeFileName } from './styledXlsx/format'

// 靠左的欄位（文字長短不一）；其餘置中
const LEFT = new Set(['姓名', '班級', '缺席場次', '備註'])
const col = header => ({ header, left: LEFT.has(header) })
const answerCol = f => ({ header: f.field_label, left: ['text', 'checkbox'].includes(f.field_type) || (f.field_label ?? '').includes('交通方式') })

// 學員可能屬多班：一班一行（訪客為空）
const classesOf = r => (r.students?.student_classes ?? []).map(c => c.class_name ?? '').filter(Boolean).join('\n')
const groupsOf = r => (r.students?.student_classes ?? []).map(c => c.group_name ?? '').filter(Boolean).join('\n')
const eventTitle = event => (event?.name ?? '活動').replace(/^\d{4}\s*/, '')

const cellOf = (field, value) => {
  if (value === undefined || value === null || value === '') return ''
  if (field.field_type === 'boolean') return value === true ? '是' : '否'
  return String(formatFieldValue(field, value))
}

/** 單一場次的工作表 */
export function buildSessionSheet(sessionRegs, session, sessionFields = []) {
  // 報到時間：讀該場次的 session_checkins（多場次的 registrations.checked_in_at 永遠是 null）
  const fields = sessionFieldsForPeriod(sessionFields, session)
  const seat = hasAnySeat(sessionRegs)
  const columns = [
    ...['學員編號', '姓名', '班級', '組別', '寮號', ...(seat ? ['座位'] : []), '報名時間', '更新時間', '報到', '報到時間'].map(col),
    ...fields.map(answerCol),
  ]
  const data = sessionRegs.map(r => {
    const ans = r.answers?.sessions?.find(x => x.session_id === session.session_id) ?? {}
    const checkedAt = r.session_checkins?.find(c => c.session_id === session.session_id)?.checked_in_at || null
    return [
      String(r.student_id ?? '訪客'), nameInTwoLines(getDisplayName(r)), classesOf(r), groupsOf(r), r.dormitory_room ?? '', ...(seat ? [getSeat(r)] : []),
      formatDateTime(r.registered_at), formatDateTime(r.updated_at), checkedAt ? '已報到' : '', formatDateTime(checkedAt),
      ...fields.map(f => cellOf(f, resolveSessionAns(f, ans))),
    ]
  })
  return dataSheet({ name: formatSessionTabLabel(session).replace('/', '-') || '場次', columns, data })
}

export function exportSessionRegistrations(sessionRegs, session, event, sessionFields = []) {
  downloadXlsx([buildSessionSheet(sessionRegs, session, sessionFields)],
    safeFileName(`${eventTitle(event)}_${formatSessionTabLabel(session)}_報名資料`) + '.xlsx')
}

/** 多場次的報到／缺席統計。缺席＝已結束的場次裡沒有刷卡紀錄的（不管有沒有先報名該場）；還沒到的不算 */
function sessionAttendance(r, sessions, now) {
  const taipei = new Date(now.getTime() + 8 * 3600 * 1000).toISOString() // 以台灣時間比較
  const today = taipei.slice(0, 10), time = taipei.slice(11, 19)
  const ended = s => !!s?.date && (s.date < today || (s.date === today && !!s.time_end && String(s.time_end).slice(0, 8) <= time))
  const checks = Array.isArray(r.session_checkins) ? r.session_checkins : []
  const checkedIds = new Set(checks.map(c => c.session_id))
  const absent = (sessions || [])
    .filter(s => !checkedIds.has(s.session_id) && ended(s))
    .sort((x, y) => `${x.date}${x.time_start ?? ''}`.localeCompare(`${y.date}${y.time_start ?? ''}`))
  return {
    lastCheckin: checks.map(c => c.checked_in_at).filter(Boolean).sort().pop() || null,
    cols: [
      checkedIds.size, absent.length, absent.map(formatSessionTabLabel).join('、'),
      Array.isArray(r.answers?.sessions) ? r.answers.sessions.length : 0,
    ],
  }
}

/** 整場活動的工作表 */
export function buildRegistrationSheet(registrations, fields, event, sessions = [], now = new Date()) {
  const isMulti = !!event?.multi_session
  const seat = hasAnySeat(registrations)
  const columns = [
    ...['學員編號', '姓名', '班級', '組別', '寮號', ...(seat ? ['座位'] : []), '報名時間', '更新時間', '報到時間'].map(col),
    ...(isMulti ? ['報到場次數', '缺席場次數', '缺席場次', '報名場次數'].map(col) : []),
    ...fields.map(answerCol),
  ]
  const data = registrations.map(r => {
    const multi = isMulti ? sessionAttendance(r, sessions, now) : null
    return [
      String(r.student_id ?? '訪客'), nameInTwoLines(getDisplayName(r)), classesOf(r), groupsOf(r), r.dormitory_room ?? '', ...(seat ? [getSeat(r)] : []),
      formatDateTime(r.registered_at), formatDateTime(r.updated_at),
      formatDateTime(multi ? multi.lastCheckin : r.checked_in_at),
      ...(multi ? multi.cols : []),
      ...fields.map(f => cellOf(f, r.answers?.[f.field_key])),
    ]
  })
  return dataSheet({ name: '報名名單', columns, data })
}

/** 檔名：民國年＋活動名稱＋學員報名資料＋MMDD */
export function exportRegistrations(registrations, fields, event, sessions = []) {
  const date = event?.date_start ?? new Date().toISOString().slice(0, 10)
  const name = `${parseInt(date.slice(0, 4)) - 1911}年${eventTitle(event)}學員報名資料${date.replace(/-/g, '').slice(4)}`
  downloadXlsx([buildRegistrationSheet(registrations, fields, event, sessions)], safeFileName(name) + '.xlsx')
}
