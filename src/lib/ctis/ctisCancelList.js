// 職責：CTIS「匯出取消名單」的純邏輯——從取消紀錄整理出要到 CTIS 取消的人。
// - 取消後又重新報名（或其實沒有取消成功，報名還在）的人不列
// - 同一人取消多次只列最近一次
// - A 開頭學員換成登記的 CTIS 學編；沒有登記的、訪客／親友 → 需到 CTIS 手動取消
// 只整理資料，不連線、不碰畫面。

import { resolveCtisId } from './ctisBuildRows'
import { DHARMA_HEADER } from './ctisDharma'
import { CTIS_ID_HEADER, CTIS_NAME_HEADER } from '../../config/ctisRules'

const isAStudentId = id => /^A/i.test(String(id || ''))
const trimName = s => String(s ?? '').replace(/[\s　]+/g, '')
const idKey = id => String(id ?? '').trim().toUpperCase()
const guestKey = (name, hostId) => `${trimName(name)}|${hostId || ''}`
const timeOf = c => new Date(c.changed_at).getTime() || 0

/** 舊紀錄的姓名可能帶「（某某 親友）」，只留姓名 */
const plainName = s => trimName(String(s ?? '').replace(/（[^（）]*親友）\s*$/, ''))

/** 目前還有報名的人：報名編號、所有可能的學編、訪客（姓名＋代報者） */
function collectActive(registrations, overrides, hostStudents) {
  const ctisOv = new Map((overrides || []).filter(o => o.norm_header === CTIS_ID_HEADER).map(o => [o.registration_id, o.value]))
  const regIds = new Set(), ids = new Set(), guests = new Set()
  for (const r of registrations || []) {
    regIds.add(r.registration_id)
    if (r.student_id) ids.add(idKey(r.student_id))
    else guests.add(guestKey(r.answers?.guest_name, r.host_student_id))
    const ov = ctisOv.has(r.registration_id) ? { [CTIS_ID_HEADER]: ctisOv.get(r.registration_id) } : {}
    const { id } = resolveCtisId(r, { overrides: ov, hostStudents })
    if (id) ids.add(idKey(id))
  }
  return { regIds, ids, guests }
}

/**
 * @param {{changes, registrations, overrides, hostStudents, students, dharmaNames}} data students＝取消者目前的學員資料（姓名、CTIS 學編）；dharmaNames＝學員編號→法名
 * @returns {{ exportable: Array<{key,ctisId,name,dharmaName,cancelledAt}>, manual: Array<{key,name,host,reason,cancelledAt}> }} 都是最近取消的在前
 */
export function buildCancelList({ changes, registrations, overrides, hostStudents, students, dharmaNames = {} }) {
  const active = collectActive(registrations, overrides, hostStudents)
  const stuById = new Map((students || []).map(s => [s.student_id, s]))
  const cancelled = (changes || [])
    .filter(c => c.change_type === 'cancelled')
    .sort((a, b) => timeOf(b) - timeOf(a))

  const seen = new Set()
  const exportable = [], manual = []
  for (const c of cancelled) {
    if (c.registration_id && active.regIds.has(c.registration_id)) continue

    if (!c.student_id) {
      const name = trimName(c.old_answers?.guest_name) || plainName(c.student_name)
      const key = `guest:${guestKey(name, c.host_student_id)}`
      if (active.guests.has(guestKey(name, c.host_student_id)) || seen.has(key)) continue
      seen.add(key)
      const host = stuById.get(c.host_student_id)?.name || c.old_answers?.host_name || c.host_student_id || ''
      manual.push({ key, name, host, reason: '訪客／親友，取消後系統沒有留下學編', cancelledAt: c.changed_at })
      continue
    }

    const stu = stuById.get(c.student_id)
    const name = trimName(stu?.name) || plainName(c.student_name)
    const ctisId = isAStudentId(c.student_id) ? String(stu?.ctis_student_id ?? '').trim() : c.student_id
    const key = idKey(ctisId || c.student_id)
    if (active.ids.has(idKey(c.student_id)) || active.ids.has(key) || seen.has(key)) continue
    seen.add(key)
    if (ctisId) exportable.push({ key, ctisId, name, dharmaName: dharmaNames[c.student_id] || '', cancelledAt: c.changed_at })
    else manual.push({ key, name, host: '', reason: 'A 開頭學員，還沒有登記 CTIS 學編', cancelledAt: c.changed_at })
  }
  return { exportable, manual }
}

/** 只留某個時間（含）之後取消的；since 空白或看不懂＝全部 */
export function cancelledSince(rows, since) {
  const t = since ? new Date(since).getTime() : NaN
  return Number.isNaN(t) ? (rows || []) : (rows || []).filter(r => new Date(r.cancelledAt).getTime() >= t)
}

/** 匯出內容：學員編號、姓名、法名三欄，跟 CTIS「下載Excel篩選格式檔」一樣 */
export function cancelListAoa(rows) {
  return [[CTIS_ID_HEADER, CTIS_NAME_HEADER, DHARMA_HEADER], ...(rows || []).map(r => [r.ctisId, r.name, r.dharmaName || ''])]
}
