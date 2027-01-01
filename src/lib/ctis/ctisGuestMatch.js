// 職責：需手動報名清單的「可能是誰」——替還沒有 CTIS 學編的訪客／親友，從學員管理找同名的人當候選（純邏輯）。
// 只提示，不自動填：同名不一定是同一人，一律由師父按「就是他」確認。
// 候選的 CTIS 學編：一般學員＝學員編號；A 開頭學員＝登記的 CTIS 學編，沒有登記就不列（幫不上忙）。

import { guestCtisIdConflict } from './ctisPreview'
import { formatPhone } from '../styledXlsx/format'

const trimName = s => String(s ?? '').replace(/[\s　]+/g, '')
const isAStudentId = id => /^A/i.test(String(id || ''))
const phoneKey = p => formatPhone(p).replace(/\D/g, '')

export const PHONE_MATCH = { SAME: 'same', DIFFERENT: 'different', UNKNOWN: 'unknown' }
const PHONE_ORDER = { same: 0, unknown: 1, different: 2 }

/** 電話比對：任一邊沒有電話 → unknown */
export function comparePhone(a, b) {
  const x = phoneKey(a), y = phoneKey(b)
  if (!x || !y) return PHONE_MATCH.UNKNOWN
  return x === y ? PHONE_MATCH.SAME : PHONE_MATCH.DIFFERENT
}

/** 要拿去學員管理查的姓名（只查訪客／親友；原樣與去空白都查，去重複） */
export function guestNamesToLookup(rows) {
  const names = new Set()
  for (const r of rows || []) {
    if (!r?.isGuest) continue
    for (const n of [String(r.registration?.answers?.guest_name ?? '').trim(), trimName(r.name)]) if (n) names.add(n)
  }
  return [...names]
}

function classText(student) {
  const classes = (student.student_classes || []).map(c => c.class_name).filter(Boolean)
  return student.active !== false && classes.length > 0 ? [...new Set(classes)].join('、') : ''
}

/** 為什麼不能選這個人；可以選回 null */
function blockedReason(ctisId, row, allRows, registrations) {
  if (guestCtisIdConflict(ctisId, registrations, row.regId)) return '他在本活動已經有自己的報名'
  const id = ctisId.toUpperCase()
  const used = (allRows || []).some(r => r.regId !== row.regId && String(r.ctisId || '').toUpperCase() === id)
  return used ? '這個學編已經填給本活動的另一筆報名' : null
}

/**
 * 每位訪客的候選人
 * @param {Array} rows 需手動報名的列（buildCtisRows 的 manual）
 * @param {Array<{student_id,name,phone,active,ctis_student_id,host_name,student_classes}>} students 同名學員
 * @param {{ allRows?:Array, registrations?:Array }} ctx allRows＝整張表的列，用來擋重複學編
 * @returns {Object<string, Array<{ctisId,name,phone,phoneMatch,classText,hostName,blocked}>>} 以 regId 為鍵；電話相同的排前面
 */
export function buildGuestCandidates(rows, students, { allRows = [], registrations = [] } = {}) {
  const byName = new Map()
  for (const s of students || []) {
    const key = trimName(s.name)
    if (!key) continue
    if (!byName.has(key)) byName.set(key, [])
    byName.get(key).push(s)
  }
  const result = {}
  for (const row of rows || []) {
    if (!row?.isGuest) continue
    const found = new Map()
    for (const s of byName.get(trimName(row.name)) || []) {
      const ctisId = String((isAStudentId(s.student_id) ? s.ctis_student_id : s.student_id) || '').trim()
      if (!ctisId || found.has(ctisId.toUpperCase())) continue
      found.set(ctisId.toUpperCase(), {
        ctisId,
        name: s.name,
        phone: formatPhone(s.phone),
        phoneMatch: comparePhone(row.phone, s.phone),
        classText: classText(s),
        hostName: s.host_name || '',
        blocked: blockedReason(ctisId, row, allRows, registrations),
      })
    }
    result[row.regId] = [...found.values()].sort((a, b) =>
      (a.blocked ? 1 : 0) - (b.blocked ? 1 : 0)
      || PHONE_ORDER[a.phoneMatch] - PHONE_ORDER[b.phoneMatch]
      || a.ctisId.localeCompare(b.ctisId))
  }
  return result
}
