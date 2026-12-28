// 職責：把「標題＋欄位＋資料列」排成工作表描述（給 writer.js 用），含欄寬、列高估算與 A4 設定（純函式）
import { STYLE, THICK, colName } from './writer.js'

// 標楷體 14 級半形字占的 Excel 欄寬單位（全形 ×2）。理論值 1.33，Excel 實際畫出來約寬一成，再留一點餘裕
const CHAR = 1.5
const LINE = 19.5 // 14 級一行的高度（點）

const isWide = ch => /[^\u0000-\u00FF\u2009\u202F]/.test(ch)
/** 文字寬度（Excel 欄寬單位）；多行取最長的一行 */
export const textWidth = v => Math.max(0, ...String(v ?? '').split('\n')
  .map(line => [...line].reduce((n, ch) => n + (isWide(ch) ? 2 : 1), 0) * CHAR))

/** 內容在這個欄寬下會佔幾行（Excel 不會自動撐開合併格與固定列高，所以要自己算） */
export function lineCount(v, width) {
  const room = Math.max(1, width - 0.6)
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

// A4 橫式扣掉邊界後可印的範圍（像素／點），留 3% 餘裕給不同印表機
const PAGE_PX = 1045 * 0.97
const PAGE_PT = 523 * 0.97
const GROUP_LINE = 22 // 16 級粗體一行的高度（點）

/**
 * 依組別（例如每台車）分區的列印名單：組別欄上下合併、字放大，每組外框粗線，換頁時不把同一組切開。
 * groupCols：要合併的欄（索引）；bigCols：其中要放大加粗的欄。相鄰且這些欄內容相同的列算同一組，
 * 第一個組別欄會加註人數。
 */
export function groupedPrintSheet({ groupCols, bigCols = groupCols, ...input }) {
  const { columns, data } = input
  const base = printSheet(input)
  const headRows = base.rows.length - data.length
  const keyOf = d => JSON.stringify(groupCols.map(c => d[c]))
  const groups = []
  data.forEach((d, i) => {
    if (i && keyOf(d) === keyOf(data[i - 1])) groups[groups.length - 1].end = i
    else groups.push({ start: i, end: i })
  })

  const visible = columns.map((c, i) => (c.hidden ? -1 : i)).filter(i => i >= 0)
  const first = visible[0], last = visible[visible.length - 1]
  const rows = base.rows.slice()
  const merges = base.merges.slice()
  for (const g of groups) {
    const size = g.end - g.start + 1
    const labels = groupCols.map((c, k) => (k ? data[g.start][c] : `${data[g.start][c]}\n（${size}人）`))
    // 合併格放不下大字時（多半是只有 1 人的車），把這一組的列平均加高
    const need = Math.max(...groupCols.map((c, k) => bigCols.includes(c)
      ? lineCount(labels[k], columns[c].width * 14 / 16) * GROUP_LINE + 4
      : lineCount(labels[k], columns[c].width) * LINE + 4))
    let total = 0
    for (let i = g.start; i <= g.end; i++) total += rows[headRows + i].height
    const extra = Math.max(0, need - total) / size
    g.height = total + extra * size
    for (let i = g.start; i <= g.end; i++) {
      const r = rows[headRows + i]
      const edge = (i === g.start ? THICK.top : 0) + (i === g.end ? THICK.bottom : 0)
      rows[headRows + i] = {
        height: r.height + extra,
        cells: r.cells.map((c, j) => {
          const k = groupCols.indexOf(j)
          const thick = edge + (j === first ? THICK.left : 0) + (j === last ? THICK.right : 0)
          if (k < 0) return { ...c, thick }
          return { v: i === g.start ? labels[k] : '', s: bigCols.includes(j) ? STYLE.group : STYLE.center, thick }
        }),
      }
    }
    if (size > 1) groupCols.forEach(c => merges.push(`${colName(c + 1)}${headRows + g.start + 1}:${colName(c + 1)}${headRows + g.end + 1}`))
  }

  // 縮放到一頁寬，並在放不下整組的地方換頁
  const px = visible.reduce((n, i) => n + columns[i].width * 7 + 5, 0)
  const scale = Math.min(100, Math.floor(PAGE_PX / px * 100))
  const room = PAGE_PT / (scale / 100) - rows.slice(0, headRows).reduce((n, r) => n + r.height, 0)
  const breaks = []
  let used = 0
  for (const g of groups) {
    if (used && used + g.height > room) { breaks.push(headRows + g.start); used = 0 }
    used += g.height
  }
  return { ...base, rows, merges, scale, breaks }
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
