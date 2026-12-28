// 職責：把「工作表描述」寫成有格式的 xlsx（標楷體、框線、灰底標題、A4 列印設定）並下載。
// 原本用的 SheetJS 免費版不能寫樣式，所以這裡直接組 xlsx 的 XML（用既有的 fflate 壓縮）。
//
// 工作表描述：{ name, cols: [{ width, hidden }], rows: [{ height, cells: [{ v, s }] }], merges: ['A1:C1'],
//   freeze: { row, col }, autoFilter: 'A1:H20', titleRows: [1, 3], titleCols: 2, landscape, fitWidth }
//   要指定換頁時改給 { scale, breaks: [第幾列之後換頁] }：Excel 用「調整成幾頁寬」時會忽略手動換頁，兩者只能擇一
//   cell 另可給 thick（見 THICK）
// 樣式代號 s 見 STYLE；v 是數字才存成數字，其餘一律存成文字。
// 儲存格格式：數字或符號開頭的文字（學員編號、電話）設「文字」才不會變形；空白與其他內容設「通用格式」，
// 使用者才能直接在空白格打公式（「文字」格式的儲存格會把公式原樣顯示）。
import { zipSync, strToU8 } from 'fflate'

export const STYLE = { none: 0, left: 1, center: 2, header: 3, title: 4, subtitle: 5, group: 8 }
/** 儲存格 thick：哪幾邊畫粗線（可相加） */
export const THICK = { top: 1, bottom: 2, left: 4, right: 8 }

const FONT = '標楷體'
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const PKG = 'http://schemas.openxmlformats.org/package/2006'
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml'

const esc = s => String(s)
  // eslint-disable-next-line no-control-regex
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** 1 → A、27 → AA */
export function colName(n) {
  let s = ''
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s
  return s
}

const font = (size, bold) => `<font>${bold ? '<b/>' : ''}<sz val="${size}"/><name val="${FONT}"/><family val="4"/><charset val="136"/></font>`
const xf = (fontId, fillId, borderId, h, numFmtId = 49) =>
  `<xf numFmtId="${numFmtId}" fontId="${fontId}" fillId="${fillId}" borderId="${borderId}" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${h}" vertical="center" wrapText="1"/></xf>`
const side = (t, style = 'thin') => `<${t} style="${style}"><color rgb="FF000000"/></${t}>`

// 框線：0 無、1 全細線、1＋n 為 THICK 組合 n（1～15）的粗線版
const BORDERS = ['<border><left/><right/><top/><bottom/><diagonal/></border>',
  ...Array.from({ length: 16 }, (_, n) =>
    `<border>${['left', 'right', 'top', 'bottom'].map(t => side(t, n & THICK[t] ? 'thick' : 'thin')).join('')}<diagonal/></border>`)]

// 樣式：每 9 個一組，第 n 組用第 n 種粗線組合；組內順序同 STYLE（6、7 是左、中的「通用格式」版）
const XF_BLOCK = 9
const XFS = Array.from({ length: 16 }, (_, n) => {
  const b = 1 + n
  return ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyFont="1"/>',
    xf(1, 0, b, 'left'), xf(1, 0, b, 'center'), xf(2, 2, b, 'center'), xf(3, 0, 0, 'center'), xf(1, 0, 0, 'center'),
    xf(1, 0, b, 'left', 0), xf(1, 0, b, 'center', 0), xf(4, 0, b, 'center')]
}).flat()

const STYLES_XML = `${HEAD}<styleSheet xmlns="${NS}">`
  // 第 0 個字型一定要是 Calibri 11：Excel 用它當欄寬的單位，換成 14 級會讓每一欄變寬、列印時整張縮小
  + `<fonts count="5"><font><sz val="11"/><name val="Calibri"/><family val="2"/></font>${font(14)}${font(14, true)}${font(20, true)}${font(16, true)}</fonts>`
  + '<fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFD9D9D9"/><bgColor indexed="64"/></patternFill></fill></fills>'
  + `<borders count="${BORDERS.length}">${BORDERS.join('')}</borders>`
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + `<cellXfs count="${XFS.length}">${XFS.join('')}</cellXfs>`
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'

// 對應的「通用格式」樣式（cellXfs 第 6、7 個）
const GENERAL = { [STYLE.left]: 6, [STYLE.center]: 7 }
const keepAsText = v => typeof v !== 'number' && /^[\s\d=+\-@.,(]/.test(String(v ?? ''))

function cellXml(cell, ref) {
  const v = cell?.v
  const base = cell?.s ?? STYLE.none
  const s = (keepAsText(v) ? base : (GENERAL[base] ?? base)) + XF_BLOCK * (cell?.thick ?? 0)
  if (v === undefined || v === null || v === '') return `<c r="${ref}" s="${s}"/>`
  if (typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="${s}"><v>${v}</v></c>`
  return `<c r="${ref}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`
}

function sheetXml(sheet, active) {
  const nCols = Math.max(1, ...sheet.rows.map(r => r.cells.length))
  const ref = `A1:${colName(nCols)}${Math.max(1, sheet.rows.length)}`
  const { row = 0, col = 0 } = sheet.freeze ?? {}
  const pane = row || col
    ? `<pane${col ? ` xSplit="${col}"` : ''}${row ? ` ySplit="${row}"` : ''} topLeftCell="${colName(col + 1)}${row + 1}" activePane="${row && col ? 'bottomRight' : row ? 'bottomLeft' : 'topRight'}" state="frozen"/>`
    : ''
  const cols = sheet.cols.map((c, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="${c.width}" customWidth="1"${c.hidden ? ' hidden="1"' : ''}/>`).join('')
  const rows = sheet.rows.map((r, i) =>
    `<row r="${i + 1}"${r.height ? ` ht="${r.height}" customHeight="1"` : ''}>${r.cells.map((c, j) => cellXml(c, `${colName(j + 1)}${i + 1}`)).join('')}</row>`).join('')
  const merges = sheet.merges?.length
    ? `<mergeCells count="${sheet.merges.length}">${sheet.merges.map(m => `<mergeCell ref="${m}"/>`).join('')}</mergeCells>` : ''
  return `${HEAD}<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="${sheet.scale ? 0 : 1}"/></sheetPr><dimension ref="${ref}"/>`
    + `<sheetViews><sheetView workbookViewId="0"${active ? ' tabSelected="1"' : ''}>${pane}</sheetView></sheetViews><sheetFormatPr defaultRowHeight="26"/>`
    + `<cols>${cols}</cols><sheetData>${rows}</sheetData>`
    + (sheet.autoFilter ? `<autoFilter ref="${sheet.autoFilter}"/>` : '') + merges
    + '<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.45" bottom="0.55" header="0.25" footer="0.25"/>'
    + `<pageSetup paperSize="9" orientation="${sheet.landscape ? 'landscape' : 'portrait'}"${sheet.scale ? ` scale="${sheet.scale}"` : ` fitToWidth="${sheet.fitWidth ?? 1}" fitToHeight="0"`}/>`
    + '<headerFooter><oddFooter>&amp;C&amp;12第 &amp;P 頁，共 &amp;N 頁</oddFooter></headerFooter>'
    + (sheet.breaks?.length ? `<rowBreaks count="${sheet.breaks.length}" manualBreakCount="${sheet.breaks.length}">${sheet.breaks.map(r => `<brk id="${r}" max="16383" man="1"/>`).join('')}</rowBreaks>` : '')
    + `<ignoredErrors><ignoredError sqref="${ref}" numberStoredAsText="1"/></ignoredErrors></worksheet>`
}

/** Excel 工作表名稱：≤31 字、不能含 : \ / ? * [ ]、不能重複 */
export function uniqueSheetNames(names) {
  const used = new Set()
  return names.map(n => {
    const base = String(n || '').replace(/[:\\/?*[\]]/g, '').replace(/^'+|'+$/g, '').trim() || '工作表'
    let out = base.slice(0, 31), i = 2
    while (used.has(out.toLowerCase())) { const tail = `(${i++})`; out = base.slice(0, 31 - tail.length) + tail }
    used.add(out.toLowerCase())
    return out
  })
}

function definedNames(sheets, names) {
  const items = sheets.flatMap((s, i) => {
    const q = `'${names[i].replace(/'/g, "''")}'!`
    const parts = []
    if (s.titleCols) parts.push(`${q}$A:$${colName(s.titleCols)}`)
    if (s.titleRows) parts.push(`${q}$${s.titleRows[0]}:$${s.titleRows[1]}`)
    const out = []
    if (s.autoFilter) {
      out.push(`<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${esc(q + s.autoFilter.replace(/([A-Z]+)(\d+)/g, '$$$1$$$2'))}</definedName>`)
    }
    if (parts.length) out.push(`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${esc(parts.join(','))}</definedName>`)
    return out
  })
  return items.length ? `<definedNames>${items.join('')}</definedNames>` : ''
}

/** 產生 xlsx 內容（Uint8Array；下載與測試共用） */
export function buildXlsx(sheets) {
  const names = uniqueSheetNames(sheets.map(s => s.name))
  const files = {
    '[Content_Types].xml': `${HEAD}<Types xmlns="${PKG}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${MIME}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${MIME}.styles+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="${MIME}.worksheet+xml"/>`).join('')}</Types>`,
    '_rels/.rels': `${HEAD}<Relationships xmlns="${PKG}/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    'xl/workbook.xml': `${HEAD}<workbook xmlns="${NS}" xmlns:r="${REL}"><bookViews><workbookView/></bookViews><sheets>${names.map((n, i) => `<sheet name="${esc(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets>${definedNames(sheets, names)}</workbook>`,
    'xl/_rels/workbook.xml.rels': `${HEAD}<Relationships xmlns="${PKG}/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${REL}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${sheets.length + 1}" Type="${REL}/styles" Target="styles.xml"/></Relationships>`,
    'xl/styles.xml': STYLES_XML,
  }
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = sheetXml(s, i === 0) })
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])), { level: 6 })
}

/** 瀏覽器下載 */
export function downloadXlsx(sheets, filename) {
  const url = URL.createObjectURL(new Blob([buildXlsx(sheets)], { type: `${MIME}.sheet` }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
