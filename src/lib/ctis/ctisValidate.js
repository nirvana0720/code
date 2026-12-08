// 職責：依每欄的 rule 檢查每一格，標紅／黃。
// 紅：必填空、格式錯、不在允許清單、條件必填空（匯出前要處理）。
// 黃：系統猜的（拆姓名、車牌兩方向不同、學編靠姓名認出），提醒確認、不擋匯出。

import { headerKey } from './ctisHeader'

export const RED = {
  REQUIRED: '必填，不能空白',
  DATE: '日期格式要是 YYYY-MM-DD',
  TIME: '時間格式要是 HH:mm',
  ONE: '只能填 1 或留空',
  NUMBER: '只能填數字',
  ALLOWED: '不在允許的選項內',
  REQUIRED_IF: '依條件必填，不能空白',
}

function isValidDate(v) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (!m) return false
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]))
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3]
}

/**
 * 檢查一格
 * @param {string} value
 * @param {object} rule { required, allowed, format, requiredIf }
 * @param {(header:string)=>string} valueOf 取同一列其他欄的值（條件必填用）
 * @returns {string|null} 紅的原因；沒問題回 null
 */
export function validateCell(value, rule, valueOf = () => '') {
  const v = String(value ?? '').trim()
  const r = rule || {}
  if (!v) {
    if (r.required) return RED.REQUIRED
    if (r.requiredIf && String(valueOf(r.requiredIf.header) ?? '').trim() === String(r.requiredIf.value)) return RED.REQUIRED_IF
    return null
  }
  if (r.format === 'date' && !isValidDate(v)) return RED.DATE
  if (r.format === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(v)) return RED.TIME
  if (r.format === 'one' && v !== '1') return RED.ONE
  if (r.format === 'number' && !/^\d+$/.test(v)) return RED.NUMBER
  if (Array.isArray(r.allowed) && r.allowed.length > 0 && !r.allowed.includes(v)) return RED.ALLOWED
  return null
}

/**
 * 檢查整張表（buildCtisRows 的結果），每格加上 level（'red'|'yellow'|null）與 reasons
 * @returns {{ rows:Array, summary:{ total:number, redRows:number, yellowRows:number, redCells:number, yellowCells:number } }}
 */
export function validateCtisRows(columns, rows) {
  const keyIdx = new Map((columns || []).flatMap((c, i) => [[headerKey(c.header), i], [c.norm ?? headerKey(c.header), i]]))
  let redRows = 0, yellowRows = 0, redCells = 0, yellowCells = 0

  const out = (rows || []).map(row => {
    const valueOf = h => {
      const i = keyIdx.get(headerKey(h))
      return i === undefined ? '' : row.cells[i]?.value
    }
    let hasRed = false, hasYellow = false
    const cells = row.cells.map((cell, i) => {
      const red = validateCell(cell.value, columns[i]?.rule, valueOf)
      const reasons = red ? [red] : [...(cell.flags || [])]
      const level = red ? 'red' : reasons.length ? 'yellow' : null
      if (level === 'red') { hasRed = true; redCells++ }
      if (level === 'yellow') { hasYellow = true; yellowCells++ }
      return { ...cell, level, reasons }
    })
    if (hasRed) redRows++
    else if (hasYellow) yellowRows++
    return { ...row, cells, level: hasRed ? 'red' : hasYellow ? 'yellow' : null }
  })

  return { rows: out, summary: { total: out.length, redRows, yellowRows, redCells, yellowCells } }
}
