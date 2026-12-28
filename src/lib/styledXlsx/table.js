// 職責：把「標題＋欄位＋資料列」排成工作表描述（給 writer.js 用），含欄寬、列高估算與 A4 設定（純函式）
import { STYLE, colName } from './writer.js'

const CHAR = 4 / 3 // 標楷體 14 級半形字占的 Excel 欄寬單位（9.33 像素 ÷ 7，全形 ×2）
const LINE = 19.5 // 14 級一行的高度（點）

const isWide = ch => /[^\u0000-\u00FF\u2009\u202F]/.test(ch)
/** 文字寬度（Excel 欄寬單位）；多行取最長的一行 */
export const textWidth = v => Math.max(0, ...String(v ?? '').split('\n')
  .map(line => [...line].reduce((n, ch) => n + (isWide(ch) ? 2 : 1), 0) * CHAR))

/** 內容在這個欄寬下會佔幾行（Excel 不會自動撐開合併格與固定列高，所以要自己算） */
export function lineCount(v, width) {
  const room = Math.max(1, width - 0.4)
  return String(v ?? '').split('\n').reduce((n, line) => n + Math.max(1, Math.ceil(textWidth(line) / room)), 0)
}

export const rowHeight = (values, widths) =>
  Math.min(409, Math.max(...values.map((v, i) => lineCount(v, widths[i] ?? 10))) * LINE + 4)

const row = (values, widths, styleOf) => ({
  height: rowHeight(values, widths),
  cells: values.map((v, i) => ({ v, s: styleOf(i) })),
})

/** 大標題＋副標題兩列（跨整張表置中） */
export function titleRows(title, subtitle, nCols) {
  const span = (v, s, height) => ({ height, cells: Array.from({ length: nCols }, (_, i) => ({ v: i ? '' : v, s })) })
  return {
    rows: [span(title, STYLE.title, 32), span(subtitle, STYLE.subtitle, 24)],
    merges: [`A1:${colName(nCols)}1`, `A2:${colName(nCols)}2`],
  }
}

/** 標題列＋資料列（columns: [{ header, width, left, hidden }]） */
export function gridRows(columns, data) {
  const widths = columns.map(c => c.width)
  return [
    row(columns.map(c => c.header), widths, () => STYLE.header),
    // 隱藏欄不參與列高，免得列印時留一大塊空白
    ...data.map(d => ({
      height: rowHeight(d.map((v, i) => (columns[i].hidden ? '' : v)), widths),
      cells: d.map((v, i) => ({ v, s: columns[i].left ? STYLE.left : STYLE.center })),
    })),
  ]
}

/** 沒給 width 的欄位依內容決定寬度（上限 maxWidth，超過就換行） */
export function autoWidths(columns, data, maxWidth = 36) {
  return columns.map((c, i) => c.width ? c : {
    ...c,
    width: Math.ceil(Math.max(8, Math.min(24, textWidth(c.header) + 3), Math.min(maxWidth, Math.max(0, ...data.map(d => textWidth(d[i]))) + 3))),
  })
}

/** 給人列印的名單：上方大標題，每頁重複標題列 */
export function printSheet({ name, title, subtitle, columns, data, landscape = true }) {
  const head = titleRows(title, subtitle, columns.length)
  return {
    name, landscape,
    cols: columns.map(c => ({ width: c.width, hidden: !!c.hidden })),
    rows: [...head.rows, ...gridRows(columns, data)],
    merges: head.merges,
    freeze: { row: 3 },
    titleRows: [1, 3],
  }
}

/** 給人查詢、篩選的資料表：第 1 列就是標題，可篩選，凍結標題列與前兩欄 */
export function dataSheet({ name, columns, data, landscape = true, freezeCols = 2 }) {
  const cols = autoWidths(columns, data)
  const total = cols.reduce((n, c) => n + c.width + 0.7, 0)
  return {
    name, landscape,
    cols: cols.map(c => ({ width: c.width })),
    rows: gridRows(cols, data),
    freeze: { row: 1, col: freezeCols },
    autoFilter: `A1:${colName(cols.length)}${data.length + 1}`,
    titleRows: [1, 1],
    titleCols: freezeCols || undefined,
    // 欄位很多時分成幾張 A4 寬，不把字縮到看不清楚
    fitWidth: Math.max(1, Math.ceil(total / (landscape ? 175 : 120))),
  }
}
