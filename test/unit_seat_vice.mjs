// 職責：座位貼條解析、座位比對、副領隊存取、分車名單順序的單元測試（純函式；資料皆為假資料）
import assert from 'node:assert/strict'
import { parseSeatLabels } from '../src/lib/seatLabelPdf.js'
import { buildSeatRows, roomDiffers, missingRegs, repeatedPicks, seatPayload } from '../src/lib/seatImportRows.js'
import { getSeat, withSeat, hasAnySeat, seatInTwoLines } from '../src/lib/seat.js'
import { viceLeadersToNote, viceLeadersFromNote, toggleRole, withoutPeople } from '../src/lib/viceLeaders.js'
import { buildCarrangementSheets } from '../src/lib/carrangeExport.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
// 仿照實際貼條的座標：編號、姓名上下兩行，座位同一行兩段，寮號上下兩行
const label = (x, y, code, name, hall, no, room1, room2) => [
  { text: room1, x: x + 138, y: y - 5.6 }, { text: code, x, y }, { text: name, x, y: y + 8 },
  { text: hall, x: x + 29, y: y + 2.4 }, { text: no, x: x + 84, y: y + 2.4 }, { text: room2, x: x + 141, y: y + 10.4 },
]
const P = i => [20.6, 210.2, 400][i]
const reg = (id, name, o = {}) => ({ registration_id: id, student_id: id, dormitory_room: null, answers: {}, students: { name, student_classes: [] }, ...o })

test('貼條解析：一列三張、多列、文字順序打亂都讀得對', () => {
  const items = [
    ...label(P(0), 16, 'A0001', '測試甲', '般若講堂', 'P18-08', '法藏苑', 'B1013-1'),
    ...label(P(1), 16, 'A0003', '測試乙', '圓明二樓', 'A18-12', '普賢寮', '327-4'),
    ...label(P(2), 16, 'B0002', '測試丙丁', '般若講堂', 'P40-16', '法藏苑', 'B318-2'),
    ...label(P(0), 56, 'B0005', '測試戊', '般若講堂', 'P40-09', '法藏苑', 'B218-2'),
  ].reverse()
  const { labels, problems } = parseSeatLabels(items)
  assert.deepEqual(problems, [])
  assert.deepEqual(labels[1], { code: 'A0003', name: '測試乙', seat: '圓明二樓A18-12', room: '普賢寮327-4' })
  assert.deepEqual(labels.map(l => l.name), ['測試甲', '測試乙', '測試丙丁', '測試戊'])
})
test('貼條解析：座位合成一段、沒有寮號也可以；讀不完整的列出編號', () => {
  const one = [{ text: 'A0001', x: 20, y: 16 }, { text: '測試甲', x: 20, y: 24 }, { text: '般若講堂 P18-08', x: 49, y: 18 }]
  assert.deepEqual(parseSeatLabels(one).labels[0], { code: 'A0001', name: '測試甲', seat: '般若講堂P18-08', room: '' })
  assert.deepEqual(parseSeatLabels([{ text: 'A0009', x: 20, y: 16 }, { text: '測試甲', x: 20, y: 24 }]).problems, ['A0009'])
})
test('比對：同名要自己選、未找到不寫入、寮號不同要勾選才更新', () => {
  const regs = [reg('1', '測試甲', { dormitory_room: '法藏苑 B1013-1' }), reg('2', '測試乙'), reg('3', '同名'), reg('4', '同名'), reg('5', '義工')]
  const rows = buildSeatRows([
    { code: 'A1', name: '測試甲', seat: 'S1', room: '法藏苑B1013-1' }, { code: 'A2', name: '測試乙', seat: 'S2', room: '普賢寮327-4' },
    { code: 'A3', name: '同名', seat: 'S3', room: '' }, { code: 'A4', name: '沒報名', seat: 'S4', room: '' },
  ], regs)
  assert.deepEqual(rows.map(r => r.status), ['matched', 'matched', 'duplicate', 'notfound'])
  assert.deepEqual(rows.map(roomDiffers), [false, true, false, false])
  assert.deepEqual(seatPayload(rows, false), [{ registration_id: '1', seat: 'S1' }, { registration_id: '2', seat: 'S2' }])
  assert.equal(seatPayload(rows, true)[1].dormitory_room, '普賢寮327-4')
  assert.deepEqual(missingRegs(rows, regs).map(r => r.registration_id), ['5'])
  assert.deepEqual(repeatedPicks([{ name: 'x', included: true, registrationId: '1' }, { name: 'x', included: true, registrationId: '1' }]), ['x'])
})
test('座位讀寫：不動其他答案，清空就拿掉；窄欄分兩行', () => {
  const a = withSeat({ identity: '信眾' }, ' 般若講堂P40-04 ')
  assert.equal(getSeat({ answers: a }), '般若講堂P40-04')
  assert.deepEqual(withSeat(a, ''), { identity: '信眾' })
  assert.equal(hasAnySeat([{ answers: null }, { answers: a }]), true)
  assert.equal(seatInTwoLines('般若講堂P40-04'), '般若講堂\nP40-04')
})
test('副領隊：存取來回一致、跟領隊互斥、移出車子就取消、別的備註不會誤認', () => {
  let car = { members: ['a', 'b', 'c'], leaders: ['a'], viceLeaders: [] }
  car = toggleRole(car, 'viceLeaders', 'b')
  assert.deepEqual(viceLeadersFromNote(viceLeadersToNote(car)), ['b'])
  assert.deepEqual(toggleRole(car, 'leaders', 'b'), { ...car, leaders: ['a', 'b'], viceLeaders: [] })
  assert.deepEqual(toggleRole(car, 'viceLeaders', 'a').leaders, [])
  assert.deepEqual(withoutPeople(car, ['b']).viceLeaders, [])
  assert.equal(viceLeadersToNote({ members: ['a'], leaders: [] }), null)
  for (const n of [null, '', '提前上山', '0f8e-司機']) assert.deepEqual(viceLeadersFromNote(n), [])
})
test('分車名單：法師→總領隊→領隊→副領隊→親友與學員；有座位才出現座位欄', () => {
  const big = { transport_up: '搭精舍車（大車）', transport_down: '搭精舍車（大車）' }
  const mk = (id, seat) => reg(id, id, { answers: withSeat(big, seat) })
  const guest = { registration_id: 'g', student_id: null, host_student_id: '總', answers: { ...big, guest_name: '小客', host_name: '總' } }
  const run = regs => buildCarrangementSheets({
    event: { name: '測試' }, regs, regMap: Object.fromEntries(regs.map(r => [r.registration_id, r])), allMonks: [{ id: 'm', name: '法師甲' }], choreLocations: {}, dateKeysAll: [null],
    carsByDir: { up: [{ car_name: '第一車', members: ['員', '副', '領', 'g', '總'], leaders: ['領'], viceLeaders: ['副'], monks: ['m'] }], down: [] },
    orphanByDir: {}, smallOverridesByDir: {}, headLeaderRegId: '總',
  })[0].rows.slice(2).map(r => r.cells.map(c => c.v))
  const [header, ...rows] = run([mk('員', '般若講堂P40-04'), mk('副'), mk('領'), guest, mk('總')])
  assert.deepEqual(rows.map(r => String(r[2]).split('\n')[0]), ['法師甲', '總', '領', '副', '小客', '員'])
  assert.deepEqual(rows.map(r => r[header.indexOf('備註')]), ['法師', '總領隊', '領隊', '副領隊', '', ''])
  assert.equal(header[header.indexOf('寮號') + 1], '座位')
  assert.equal(rows[5][header.indexOf('座位')], '般若講堂P40-04')
  assert.ok(rows.every(r => r.length === header.length))
  assert.equal(run([mk('員'), mk('副'), mk('領'), guest, mk('總')])[0].includes('座位'), false)
})

console.log('')
console.log('=== 座位與副領隊：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
