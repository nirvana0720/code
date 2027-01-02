// 職責：CTIS「匯出取消名單」的純邏輯單元測試（不連線 Supabase，全部假資料）
// 執行：node test/run_unit.mjs
import assert from 'node:assert/strict'
import * as XLSX from '@e965/xlsx'
import { buildCancelList, cancelledSince, cancelListAoa } from '../src/lib/ctis/ctisCancelList.js'
import { writeCtisCancelXlsx, ctisCancelFileName, ctisExportFileName } from '../src/lib/ctis/ctisExport.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) } catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const cancel = (regId, student_id, student_name, changed_at, more = {}) =>
  ({ registration_id: regId, student_id, student_name, changed_at, change_type: 'cancelled', old_answers: {}, ...more })
const T = d => `2027-01-0${d}T02:00:00Z`
const build = d => buildCancelList({ changes: [], registrations: [], overrides: [], hostStudents: [], students: [], ...d })

test('一般學員列出，最近取消的在前；新增、修改的紀錄不算', () => {
  const r = build({ changes: [cancel('r1', '100000001', '王範例', T(1)), cancel('r2', '100000002', '陳範例', T(2)),
    { ...cancel('r3', '100000003', '林範例', T(3)), change_type: 'modified' }] })
  assert.deepEqual(r.exportable.map(x => [x.ctisId, x.name]), [['100000002', '陳範例'], ['100000001', '王範例']])
})
test('取消後又重新報名、或報名其實還在 → 不列', () => {
  const r = build({
    changes: [cancel('r1', '100000001', '王範例', T(1)), cancel('r2', null, '訪範例（王範例 親友）', T(1), { host_student_id: 'h1' })],
    registrations: [{ registration_id: 'r9', student_id: '100000001' }, { registration_id: 'r2', student_id: null, answers: { guest_name: '訪範例' } }],
  })
  assert.deepEqual(r, { exportable: [], manual: [] })
})
test('重新報名時改由別人代報，並填了同一個學編 → 不列', () => {
  const r = build({
    changes: [cancel('r1', '100000001', '王範例', T(1))],
    registrations: [{ registration_id: 'r9', student_id: null, host_student_id: 'h1', answers: { guest_name: '王範例' } }],
    overrides: [{ registration_id: 'r9', norm_header: '學員編號', value: '100000001' }],
  })
  assert.equal(r.exportable.length, 0)
})
test('同一人取消兩次只列最近一次', () => {
  const r = build({ changes: [cancel('r1', '100000001', '王範例', T(1)), cancel('r2', '100000001', '王範例', T(3))] })
  assert.deepEqual(r.exportable.map(x => x.cancelledAt), [T(3)])
})
test('A 開頭：有登記用 CTIS 學編，沒登記列手動', () => {
  const r = build({
    changes: [cancel('r1', 'A115001', '王範例', T(1)), cancel('r2', 'A115002', '陳範例', T(1))],
    students: [{ student_id: 'A115001', name: '王範例', ctis_student_id: '100000009' }, { student_id: 'A115002', name: '陳範例' }],
    dharmaNames: { A115001: '傳二' },
  })
  assert.deepEqual(r.exportable.map(x => [x.ctisId, x.dharmaName]), [['100000009', '傳二']])
  assert.deepEqual(r.manual.map(x => x.name), ['陳範例'])
})
test('訪客列手動並帶出代報者；同一訪客重新代報就不列', () => {
  const c = cancel('r1', null, '訪範例（王範例 親友）', T(1), { host_student_id: 'h1', old_answers: { guest_name: '訪範例' } })
  const students = [{ student_id: 'h1', name: '王範例' }]
  assert.deepEqual(build({ changes: [c], students }).manual.map(x => [x.name, x.host]), [['訪範例', '王範例']])
  const again = { registration_id: 'r9', student_id: null, host_student_id: 'h1', answers: { guest_name: '訪範例' } }
  assert.equal(build({ changes: [c], students, registrations: [again] }).manual.length, 0)
})
test('只列某個時間之後取消的；空白＝全部', () => {
  const rows = [{ cancelledAt: T(3) }, { cancelledAt: T(1) }]
  assert.equal(cancelledSince(rows, T(2)).length, 1)
  assert.equal(cancelledSince(rows, '').length, 2)
})
test('Excel 是學員編號、姓名、法名三欄（沒有法名留空），學編是文字；檔名分得出來', () => {
  const rows = [{ ctisId: '012345678', name: '王範例', dharmaName: '傳一' }, { ctisId: '2', name: '陳範例' }]
  assert.deepEqual(cancelListAoa(rows), [['學員編號', '姓名', '法名'], ['012345678', '王範例', '傳一'], ['2', '陳範例', '']])
  const ws = XLSX.read(writeCtisCancelXlsx(rows), { type: 'array' }).Sheets.Sheet1
  assert.equal(ws['!ref'], 'A1:C3')
  assert.deepEqual([ws.A2.t, ws.A2.v], ['s', '012345678'])
  const ev = { name: '範例法會', date_start: '2027-02-06' }, now = new Date(2027, 0, 2)
  assert.equal(ctisCancelFileName(ev, now), '116_範例法會_CTIS取消名單_0102.xlsx')
  assert.equal(ctisExportFileName(ev, now), '116_範例法會_CTIS匯入_0102.xlsx')
})

console.log(`\nCTIS 取消名單：${pass} 通過，${fail} 失敗`)
if (fail > 0) process.exitCode = 1
