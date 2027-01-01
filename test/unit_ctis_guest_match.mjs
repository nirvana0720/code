// 職責：CTIS 需手動報名清單「可能是誰」的純邏輯單元測試（不連線 Supabase，全部假資料）
// 執行：node test/run_unit.mjs
import assert from 'node:assert/strict'
import { buildGuestCandidates, comparePhone, guestNamesToLookup } from '../src/lib/ctis/ctisGuestMatch.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) } catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const guest = (regId, name, phone = '') => ({ regId, name, phone, isGuest: true, ctisId: '', registration: { answers: { guest_name: name } } })
const stu = (student_id, name, more = {}) => ({ student_id, name, phone: null, active: true, student_classes: [], ...more })

test('電話比對：橫線、+886 不影響；缺一邊就是無法比對', () => {
  assert.equal(comparePhone('0900-000-001', '+886900000001'), 'same')
  assert.equal(comparePhone('0900000001', '0900000002'), 'different')
  assert.equal(comparePhone('', '0900000002'), 'unknown')
})
test('要查的姓名：只查訪客，含原樣與去空白，不重複', () => {
  const a = guest('r1', '王範例'); a.registration.answers.guest_name = '王 範例'
  assert.deepEqual(guestNamesToLookup([a, guest('r2', '王範例'), { regId: 'r3', name: '陳範例', isGuest: false }]), ['王 範例', '王範例'])
})
test('同名兩位都列出，電話相同排前面；不同名不列', () => {
  const r = buildGuestCandidates([guest('r1', '陳範例', '0900000003')], [
    stu('100000002', '陳範例', { phone: '0900000002' }), stu('100000003', '陳 範例', { phone: '0900-000-003' }), stu('100000004', '林範例'),
  ])
  assert.deepEqual(r.r1.map(c => [c.ctisId, c.phoneMatch]), [['100000003', 'same'], ['100000002', 'different']])
})
test('A 開頭學員：用登記的 CTIS 學編；沒登記不列', () => {
  const r = buildGuestCandidates([guest('r1', '王範例')], [stu('A115001', '王範例'), stu('A115002', '王範例', { ctis_student_id: '100000009' })])
  assert.deepEqual(r.r1.map(c => c.ctisId), ['100000009'])
})
test('非在籍或沒有班級 → 沒有班別文字；在籍列出班別', () => {
  const r = buildGuestCandidates([guest('r1', '王範例')], [
    stu('1', '王範例', { active: false, student_classes: [{ class_name: '夜間初級班' }] }), stu('2', '王範例', { student_classes: [{ class_name: '夜間初級班' }] }),
  ])
  assert.deepEqual(r.r1.map(c => c.classText), ['', '夜間初級班'])
})
test('本活動已有自己的報名、或學編已填給另一筆 → 不能選', () => {
  const row = guest('r1', '王範例')
  const r = buildGuestCandidates([row], [stu('1', '王範例'), stu('2', '王範例'), stu('3', '王範例')], {
    registrations: [{ registration_id: 'x', student_id: '1' }], allRows: [row, { regId: 'y', ctisId: '2' }],
  })
  assert.deepEqual(r.r1.map(c => [c.ctisId, !!c.blocked]), [['3', false], ['1', true], ['2', true]])
})
test('查無同名 → 空陣列；不是訪客不處理', () => {
  const r = buildGuestCandidates([guest('r1', '無範例'), { regId: 'r2', isGuest: false, name: '王範例' }], [stu('1', '王範例')])
  assert.deepEqual(r, { r1: [] })
})

console.log(`\nCTIS 可能是誰：${pass} 通過，${fail} 失敗`)
if (fail > 0) process.exitCode = 1
