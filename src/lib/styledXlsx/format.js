// 職責：匯出 Excel 共用的文字格式化（純函式）

/** 手機號碼統一成 0910-228-110；市話、分機或不完整的號碼維持原樣 */
export function formatPhone(value) {
  const text = String(value ?? '').trim()
  const digits = text.replace(/[\s\-－()（）]/g, '').replace(/^\+?886(?=9\d{8}$)/, '0')
  return /^09\d{8}$/.test(digits) ? `${digits.slice(0, 4)}-${digits.slice(4, 7)}-${digits.slice(7)}` : text
}

/** ISO 時間 → 台北時間「2026/12/10 11:20」（24 小時制）；空值回空字串 */
export function formatDateTime(iso) {
  if (!iso) return ''
  const t = new Date(iso)
  if (Number.isNaN(t.getTime())) return ''
  const s = new Date(t.getTime() + 8 * 3600 * 1000).toISOString()
  return `${s.slice(0, 10).replaceAll('-', '/')} ${s.slice(11, 16)}`
}

/** 活動日期「2027/01/14 ～ 2027/01/15」；同一天只寫一次 */
export function formatDateRange(start, end) {
  if (!start) return ''
  const f = d => String(d).replaceAll('-', '/')
  return !end || end === start ? f(start) : `${f(start)} ～ ${f(end)}`
}

/** 「王小華（王大明 親友）」→ 括號移到第 2 行，姓名欄才不會太寬；其他姓名不變 */
export const nameInTwoLines = name => String(name ?? '').replace(/^(.+?)\s*（([^（）]+ 親友)）$/, '$1\n（$2）')

/** 去掉檔名不能用的字 */
export const safeFileName = name => String(name || '活動').replace(/[\\/:*?"<>|]/g, '_').trim()
