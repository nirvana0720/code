// 職責：匯出 Excel 格式（電話、欄寬換行、工作表描述、xlsx 內容）的單元測試（純函式；資料皆為假資料）
import assert from 'node:assert/strict'
import * as XLSX from '@e965/xlsx'
import { unzipSync, strFromU8 } from 'fflate'
import { formatPhone, formatDateTime, formatDateRange, nameInTwoLines } from '../src/lib/styledXlsx/format.js'
import { buildXlsx, uniqueSheetNames, colName } from '../src/lib/styledXlsx/writer.js'
import { lineCount, dataSheet, groupedPrintSheet } from '../src/lib/styledXlsx/table.js'
import { buildCarrangementSheets } from '../src/lib/carrangeExport.js'
import { withoutRideNote } from '../src/lib/carNoteText.js'
import { buildChoreListSheets, buildChoreRosterSheets } from '../src/lib/choreExport.js'
import { buildStudentSheet } from '../src/lib/studentExport.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const rowsOf = sheet => sheet.rows.map(r => r.cells.map(c => c.v))
const read = sheets => XLSX.read(buildXlsx(sheets), { type: 'array' })

test('手機統一成 0910-228-110；市話與不完整號碼不動', () => {
  for (const v of ['0910228110', '0910-228-110', '0910 228110', '+886910228110']) assert.equal(formatPhone(v), '0910-228-110')
  assert.equal(formatPhone('03-9334423'), '03-9334423')
  assert.equal(formatPhone('091022811'), '091022811')
  assert.equal(formatPhone(null), '')
})
test('親友說明移到姓名第 2 行；其他姓名不變', () => {
  assert.equal(nameInTwoLines('測試戊（測試甲 親友）'), '測試戊\n（測試甲 親友）')
  for (const n of ['測試甲', '測試己（法名）', '']) assert.equal(nameInTwoLines(n), n)
})
test('時間用台北時間 24 小時制；同一天的日期只寫一次', () => {
  assert.equal(formatDateTime('2026-12-10T16:05:00Z'), '2026/12/11 00:05')
  assert.equal(formatDateTime(null), '')
  assert.equal(formatDateRange('2027-01-14', '2027-01-14'), '2027/01/14')
})
test('太長會算成兩行；欄號與工作表名稱', () => {
  assert.equal(lineCount('短', 20), 1)
  for (const r of ['九樓禪堂05-02', '法藏苑B1013-2']) assert.equal(lineCount(r, 21), 1)
  assert.equal(lineCount('這是一段很長很長很長很長的備註', 20), 3)
  assert.equal(colName(27), 'AA')
  assert.deepEqual(uniqueSheetNames(['a/b', 'ab', '']), ['ab', 'ab(2)', '工作表'])
})
test('學員編號、電話是文字；特殊符號不會弄壞檔案；= 開頭不變公式', () => {
  const s = dataSheet({ name: 'A&B', columns: ['學員編號', '備註'].map(header => ({ header })), data: [['012345678', '=1+1 <&">']] })
  const ws = read([s]).Sheets['A&B']
  assert.equal(ws.A2.t, 's'); assert.equal(ws.A2.v, '012345678')
  assert.equal(ws.B2.v, '=1+1 <&">'); assert.equal(ws.B2.f, undefined)
})
test('空白格與姓名是通用格式（可直接打公式），學員編號、電話維持文字格式', () => {
  const s = dataSheet({ name: 'A', columns: ['編號', '姓名', '電話', '備註'].map(header => ({ header })), data: [['012345678', '測試甲', '0910-228-110', '']] })
  const files = unzipSync(buildXlsx([s]))
  const sheet = strFromU8(files['xl/worksheets/sheet1.xml'])
  const xfs = strFromU8(files['xl/styles.xml']).split('<cellXfs')[1].match(/<xf [^>]*>/g)
  const fmt = ref => xfs[Number(sheet.match(new RegExp(`<c r="${ref}" s="(\\d+)"`))[1])].match(/numFmtId="(\d+)"/)[1]
  assert.deepEqual(['A2', 'B2', 'C2', 'D2'].map(fmt), ['49', '0', '49', '0'])
  // 每一種樣式都要用標楷體（字型 0 是 Calibri，只給欄寬當單位）
  assert.ok(xfs.slice(1, 9).every(x => !x.includes('fontId="0"')))
})
test('分車名單：學員電話帶出、班級組別隱藏、A4 橫式', () => {
  const reg = { registration_id: 'a', student_id: '900000001', students: { name: '測試甲', phone: '0910228110', student_classes: [{ class_name: '日間初級班', group_name: '男1組' }] }, answers: { transport_up: '搭精舍車（大車）', transport_down: '搭精舍車（大車）' } }
  const [sheet] = buildCarrangementSheets({
    event: { name: '測試', date_start: '2027-01-15' }, regs: [reg], regMap: { a: reg }, allMonks: [], choreLocations: {}, dateKeysAll: [null],
    carsByDir: { up: [{ car_name: '第一車', members: ['a'] }], down: [] }, orphanByDir: {}, smallOverridesByDir: {},
  })
  const [, sub, header, row] = rowsOf(sheet)
  assert.ok(sub[0].includes('去程 1 人　回程 0 人'))
  assert.equal(row[header.indexOf('電話')], '0910-228-110')
  assert.equal(row[header.indexOf('班級')], '日間初級班')
  assert.deepEqual(header.filter((_, i) => sheet.cols[i].hidden), ['班級', '組別'])
  const xml = strFromU8(unzipSync(buildXlsx([sheet]))['xl/worksheets/sheet1.xml'])
  // 欄寬單位以 Calibri 11 計（7 像素＋5）；A4 橫式可印寬度約 1045 像素，不必縮小就放得下
  const px = sheet.cols.filter(c => !c.hidden).reduce((n, c) => n + c.width * 7 + 5, 0)
  assert.ok(px <= 1045, `寬 ${px}`)
  assert.match(strFromU8(unzipSync(buildXlsx([sheet]))['xl/styles.xml']), /<fonts count="5"><font><sz val="11"\/><name val="Calibri"/)
  assert.ok(xml.includes('paperSize="9" orientation="landscape" fitToWidth="1"'))
})
test('備註拿掉「跟誰同車」，其他內容與「不要同車」都保留', () => {
  for (const n of ['與測試甲同車', '和測試甲同車', '測試甲同車', '與測試甲、測試乙共乘', '希望和測試甲一起坐', '車位與測試甲共乘', '跟測試甲同一台車，謝謝'.slice(0, 8)]) assert.equal(withoutRideNote(n), '', n)
  assert.equal(withoutRideNote('與測試甲', new Set(['測試甲'])), '')
  assert.equal(withoutRideNote('和氣組長'), '和氣組長')
  const names = new Set(['黃小珠', '邱小姮', '吳小藝'])
  for (const n of ['共乘黃小珠、邱小姮', '共乘：黃小珠', '共乘者黃小珠 邱小姮', '共乘黃小珠，邱小姮', '共乘黃小珠/邱小姮', '黃小珠、邱小姮共乘', '載黃小珠、邱小姮', '共乘黃小珠、周小娟', '共乘黃小珠等2人']) assert.equal(withoutRideNote(n, names), '', n)
  assert.equal(withoutRideNote('共乘黃小珠、邱小姮，素食', names), '素食')
  for (const n of ['共乘需要前座', '載供品上山', '黃小珠親友', '不要與黃小珠共乘']) assert.equal(withoutRideNote(n, names), n, n)
  assert.equal(withoutRideNote('可參加法會/和測試甲同車'), '可參加法會')
  assert.equal(withoutRideNote('膝蓋不好，希望坐前排，並與母親同車'), '膝蓋不好，希望坐前排')
  assert.equal(withoutRideNote('膝蓋不好與測試甲同車'), '膝蓋不好')
  assert.equal(withoutRideNote('與測試甲同車、素食'), '素食')
  assert.equal(withoutRideNote('與測試甲同車同寮'), '與測試甲同寮')
  for (const n of ['不要與測試甲同車', '與測試甲同寮', '會暈車', '測試甲親友', '素食', '']) assert.equal(withoutRideNote(n), n, n)
})
test('總領隊在備註寫「總領隊」，並排在領隊最前面；一般領隊不變', () => {
  const reg = (id, note) => ({ registration_id: id, student_id: id, students: { name: id, student_classes: [] }, answers: { transport_up: '搭精舍車（大車）', transport_down: '搭精舍車（大車）', note_to_temple: note } })
  const regs = [reg('a', '與c同車'), reg('b'), reg('c')]
  const [sheet] = buildCarrangementSheets({
    event: { name: '測試' }, regs, regMap: Object.fromEntries(regs.map(r => [r.registration_id, r])), allMonks: [], choreLocations: {}, dateKeysAll: [null],
    carsByDir: { up: [{ car_name: '第一車', members: ['a', 'b', 'c'], leaders: ['a', 'b'] }], down: [] }, orphanByDir: {}, smallOverridesByDir: {}, headLeaderRegId: 'b',
  })
  const [, , header, ...rows] = rowsOf(sheet)
  assert.deepEqual(rows.map(r => [r[header.indexOf('姓名')], r[header.indexOf('備註')]]), [['b', '總領隊'], ['a', '領隊'], ['c', '']])
})
test('小車分區：同車合併、外框粗線、換頁不切開同一台車', () => {
  const columns = [{ header: '序號', width: 8 }, { header: '車次', width: 12 }, { header: '車號', width: 15 }, { header: '姓名', width: 23 }, { header: '班級', width: 17, hidden: true }]
  const sizes = [4, 1, ...Array(12).fill(4)]
  const data = sizes.flatMap((n, c) => Array.from({ length: n }, (_, i) => [0, `小車${c + 1}`, `ABC-${c}`, `人${i}`, 'x']))
  const s = groupedPrintSheet({ name: '小車', title: 't', subtitle: 's', columns, data, groupCols: [1, 2] })
  assert.ok(s.merges.includes('B4:B7') && s.merges.includes('C4:C7'))
  assert.equal(s.rows[3].cells[1].v, '小車1\n（4人）')
  assert.equal(s.rows[4].cells[1].v, '')
  assert.deepEqual([s.rows[3].cells[0].thick, s.rows[4].cells[0].thick, s.rows[6].cells[3].thick], [5, 4, 10])
  assert.ok(s.rows[7].height >= 48) // 只有 1 人的車也放得下兩行大字
  const starts = new Set(); let row = 3
  for (const n of sizes) { starts.add(row); row += n }
  assert.ok(s.breaks.length >= 2 && s.breaks.every(b => starts.has(b)))
  const files = unzipSync(buildXlsx([s]))
  const xml = strFromU8(files['xl/worksheets/sheet1.xml'])
  assert.ok(xml.includes(`<brk id="${s.breaks[0]}"`) && xml.includes('fitToPage="0"') && xml.includes(`scale="${s.scale}"`))
  const used = Math.max(...[...xml.matchAll(/ s="(\d+)"/g)].map(m => +m[1]))
  assert.ok(used < Number(strFromU8(files['xl/styles.xml']).match(/<cellXfs count="(\d+)"/)[1]))
})
test('坡務總表：人數是實際排入的人數，不是名額；性別不明另外註明', () => {
  const chore = { chore_id: 'c', session: '上午', unit: '環保組', leader_name: '測試乙', quota_male: 9, quota_female: 9, chore_date: '2027-01-15' }
  const members = { 上午: ['male', 'male', 'female', 'unknown'].map((gender, i) => ({ chore_id: 'c', name: '人' + i, gender, car_name: i ? '第二車' : '第一車' })) }
  const sheets = buildChoreRosterSheets({ name: '測試' }, [chore], members)
  assert.deepEqual(sheets.map(s => s.name), ['小組長 測試乙', '總領隊總表'])
  const row = rowsOf(sheets[1])[5]
  assert.deepEqual(row.slice(2, 6), ['01/15', '上午', 2, 1])
  assert.ok(row[12].startsWith('第一車：人0\n第二車：人1、人2、人3\n（另有 1 人性別不明'))
  assert.equal(read(buildChoreListSheets({ name: '測試' }, [chore], members)).SheetNames[0], '上午環保組')
})
test('學員名單匯出後，標題與內容能再匯入', () => {
  const wb = read([buildStudentSheet([
    { student_id: '900000002', name: '測試丙', phone: '0910228110', active: true, student_classes: [{ class_name: 'A' }, { class_name: 'B' }] },
    { student_id: '900000001', name: '測試丁', active: false },
  ])])
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' })
  assert.equal(rows.length, 2)
  assert.deepEqual(Object.keys(rows[0]), ['學員編號', '姓名', '班級', '組別', '電話'])
  assert.equal(rows[0].學員編號, '900000002')
})

console.log('')
console.log('=== 匯出格式：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
