// 職責：山上審核用的「簡單名單」Excel 匯出（學員編號、姓名、身分別、交通方式、審核狀態）。
//
// 欄位辨識：
// - 身分別：pickRoleField(fields, 'identity', 'identity')（dashboard_role = 'identity' 優先）
// - 交通方式：dashboard_role 沒有交通角色（只有 identity／lunch_total／parking_kind），
//   沿用 computeDashboardStats 的寫死 field_key：transport_up（或舊的 transport）＋ transport_down

import { getDisplayName, pickRoleField, formatFieldValue } from './eventDetailHelpers'
import { approvalLabel } from './approvalConstants'
import { dataSheet } from './styledXlsx/table'
import { downloadXlsx } from './styledXlsx/writer'
import { nameInTwoLines, safeFileName } from './styledXlsx/format'

const HEADER = ['學員編號', '姓名', '身分別', '交通方式', '審核狀態']

function fieldText(field, answers) {
  if (!field) return ''
  const v = formatFieldValue(field, answers?.[field.field_key])
  return v === '-' ? '' : String(v ?? '')
}

/** 組出資料列（不含表頭），獨立出來方便預覽／測試 */
export function buildApprovalRows(registrations, fields = []) {
  const identityField = pickRoleField(fields, 'identity', 'identity')
  const upField = fields.find(f => f.field_key === 'transport_up') ?? fields.find(f => f.field_key === 'transport')
  const downField = fields.find(f => f.field_key === 'transport_down')

  return (registrations || []).map(r => {
    const up = fieldText(upField, r.answers)
    const down = fieldText(downField, r.answers)
    const transport = upField && downField
      ? [up && `去：${up}`, down && `回：${down}`].filter(Boolean).join('\n')
      : (up || down)
    return [
      String(r.student_id ?? '訪客'),
      nameInTwoLines(getDisplayName(r)),
      fieldText(identityField, r.answers),
      transport,
      approvalLabel(r.approval_status),
    ]
  })
}

/** 下載簡單名單 Excel；檔名：民國年＋活動名稱＋審核名單＋MMDD */
export function exportApprovalList(registrations, fields, event) {
  const columns = HEADER.map(header => ({ header, left: ['姓名', '交通方式'].includes(header) }))
  const sheet = dataSheet({ name: '審核名單', columns, data: buildApprovalRows(registrations, fields), landscape: false, freezeCols: 0 })

  const eventName = (event?.name ?? '活動').replace(/^\d{4}\s*/, '')
  const dateBase = event?.date_start ?? new Date().toISOString().slice(0, 10)
  const rocYear = parseInt(dateBase.slice(0, 4)) - 1911
  const mmdd = dateBase.replace(/-/g, '').slice(4)
  downloadXlsx([sheet], safeFileName(`${rocYear}年${eventName}審核名單${mmdd}`) + '.xlsx')
}
