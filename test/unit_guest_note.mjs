// 職責：備註題目代號相容（getGuestNote）與「依備註排同車」的單元測試（純函式；資料皆為假資料）
import assert from 'node:assert/strict'
import { getGuestNote, findGuestHost } from '../src/lib/carrangeHelpers.js'
import autoArrange from '../src/lib/autoArrange.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const student = (id, name, cls, answers = {}) => ({
  registration_id: id, student_id: id, students: { name, student_classes: [{ class_name: cls, group_name: '1組' }] },
  answers: { transport_up: '搭精舍車（大車）', ...answers },
})

test('範本的備註代號 note_to_temple 讀得到；舊代號仍可用；前面的空白不會擋住後面的', () => {
  assert.equal(getGuestNote({ answers: { note_to_temple: '測試甲親友' } }), '測試甲親友')
  for (const k of ['備註', 'note', 'memo', 'beizhu']) assert.equal(getGuestNote({ answers: { [k]: 'x' } }), 'x')
  assert.equal(getGuestNote({ answers: { note: '', note_to_temple: 'y' } }), 'y')
  assert.equal(getGuestNote({ answers: { note_to_temple: null } }), '')
  assert.equal(getGuestNote({}), '')
})
test('訪客備註寫「某某親友」→ 找得到對應學員', () => {
  const guest = { registration_id: 'g', student_id: null, answers: { guest_name: '測試訪客', note_to_temple: '測試甲親友' } }
  assert.equal(findGuestHost(guest, [student('a', '測試甲', '日間初級班')])?.registration_id, 'a')
})
test('自動排車：備註寫要和某人同車 → 不同班也排在同一台', () => {
  const people = [
    student('a', '測試甲', '日間初級班', { note_to_temple: '與測試丁同車' }), student('b', '測試乙', '日間初級班'),
    student('c', '測試丙', '夜間高級班'), student('d', '測試丁', '夜間高級班'),
  ]
  const { cars } = autoArrange(people, 2, 2, [], {})
  assert.ok(cars.some(c => c.members.includes('a') && c.members.includes('d')))
})

console.log('')
console.log('=== 備註讀取：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
