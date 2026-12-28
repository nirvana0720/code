// 職責：推動看板「匯出統計」Excel（內容由 stats.js 的 buildExportRows 產生，這裡只負責排版與下載）。
// 工作表：「總覽」（數字＋各班各組）；多場次活動每個場次另一張。
// 檔名：民國年_活動名稱_推動統計_MMDD.xlsx（民國年＝西元−1911，台北日期）。
import { STYLE, downloadXlsx } from '../styledXlsx/writer'
import { titleRows, gridRows, rowHeight } from '../styledXlsx/table'
import { buildExportRows, toTaipeiDate } from './stats'

const CLASS_COLUMNS = [
  { header: '班級', width: 25, left: true }, { header: '組別', width: 13 }, { header: '在籍', width: 9 }, { header: '報名', width: 9 },
  { header: '參與率', width: 11 }, { header: '取消\n（未再報名）', width: 18 }, { header: '義工', width: 9 },
]

// 一張工作表（A4 直式）：上面「項目／數值」，空一列，下面各班各組表
function buildSheet(eventName, label, { summary, classRows }) {
  const head = titleRows(`${eventName}　推動統計`, label, CLASS_COLUMNS.length)
  const pair = (a, b, sb) => ({ height: rowHeight([a, b], [25, 13]), cells: [{ v: a, s: STYLE.header }, { v: b, s: sb }] })
  return {
    name: label, landscape: false,
    cols: CLASS_COLUMNS.map(c => ({ width: c.width })),
    rows: [
      ...head.rows, pair('項目', '數值', STYLE.header), ...summary.map(([k, v]) => pair(k, v, STYLE.center)),
      { height: 12, cells: [] }, ...gridRows(CLASS_COLUMNS, classRows),
    ],
    merges: head.merges,
  }
}

export function exportFileName(eventName, today = new Date()) {
  const d = toTaipeiDate(today)
  const roc = Number(d.slice(0, 4)) - 1911
  const safe = String(eventName || '活動').replace(/[\\/:*?"<>|]/g, '')
  return `${roc}_${safe}_推動統計_${d.slice(5, 7)}${d.slice(8, 10)}.xlsx`
}

/** 組出全部工作表（data＝admin_get_dashboard 回傳） */
export function buildStatsSheets(data, { today = new Date() } = {}) {
  const rows = buildExportRows(data, { today })
  const name = data?.event?.name ?? '活動'
  return [buildSheet(name, '總覽', rows), ...rows.sessions.map(s => buildSheet(name, s.label || '場次', s))]
}

/** 下載推動統計 Excel */
export function exportDashboardStats(data, { today = new Date() } = {}) {
  downloadXlsx(buildStatsSheets(data, { today }), exportFileName(data?.event?.name, today))
}
