// 職責：「發心組別」選「其他」時帶出學員填的組別（分車名單共用函式＋CTIS 批次報名）；資料皆為假資料
import assert from 'node:assert/strict'
import { volunteerGroupText } from '../src/lib/registrationHelpers.js'
import { buildCtisRows } from '../src/lib/ctis/ctisBuildRows.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const other = { volunteer_group: '其他', 欲發心組別: ' 文宣組 ' }

test('選其他且有填 → 填的內容；沒填 → 其他；選一般組別 → 照原樣（不管殘留文字）', () => {
  assert.equal(volunteerGroupText(other), '文宣組')
  assert.equal(volunteerGroupText({ volunteer_group: '其他' }), '其他')
  assert.equal(volunteerGroupText({ volunteer_group: '其他', 欲發心組別: ' ' }), '其他')
  assert.equal(volunteerGroupText({ volunteer_group: '大寮', 欲發心組別: '文宣組' }), '大寮')
  assert.equal(volunteerGroupText({}), '')
  assert.equal(volunteerGroupText(undefined), '')
})
const ctisValue = (answers, allowed, optionMap) => buildCtisRows({
  event: { date_start: '2026-12-31', date_end: '2027-01-01' },
  columns: [{ header: '欲發心組別', rule: { allowed }, mapping: { kind: 'field', fieldKey: 'volunteer_group', optionMap } }],
  registrations: [{ registration_id: 'r1', student_id: '100000001', students: { name: '測試甲' }, answers }],
  fields: [{ field_key: 'volunteer_group', field_type: 'radio' }],
}).rows[0].cells[0].value
test('CTIS：山上沒限定選項，或填的內容在允許清單 → 帶出填的內容', () => {
  assert.equal(ctisValue(other, []), '文宣組')
  assert.equal(ctisValue(other, ['大寮', '文宣組']), '文宣組')
})
test('CTIS：填的內容不在允許清單 → 維持原本的「其他」與師父設定的對照', () => {
  assert.equal(ctisValue(other, ['大寮', '其他'], { 其他: '其他' }), '其他')
  assert.equal(ctisValue(other, ['大寮', '機動組'], { 其他: '機動組' }), '機動組')
  assert.equal(ctisValue({ volunteer_group: '大寮' }, ['大寮']), '大寮')
})

console.log('')
console.log('=== 義工組別：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
