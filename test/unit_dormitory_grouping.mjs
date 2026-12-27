// 職責：領隊報到頁「寮區」分組（同寮房合併、依床位排序）的單元測試（純函式；資料皆為假資料）
import assert from 'node:assert/strict'
import { splitDormitoryRoom, groupMembersByDormitory } from '../src/lib/dormitoryGrouping.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const member = (id, room) => ({
  registration_id: id,
  registrations: { dormitory_room: room, student_id: id, students: { name: id, student_classes: [] }, answers: {} },
})

test('拆出寮房與床位；沒有床位的寮號維持原樣', () => {
  assert.deepEqual(splitDormitoryRoom('中智寮514-1'), { room: '中智寮514', bed: '514-1' })
  assert.deepEqual(splitDormitoryRoom('法藏苑B218-1'), { room: '法藏苑B218', bed: 'B218-1' })
  assert.deepEqual(splitDormitoryRoom(' 西覺苑102－12 '), { room: '西覺苑102', bed: '102-12' })
  for (const r of ['中智寮514', '5-12', '大寮A-3', '']) assert.deepEqual(splitDormitoryRoom(r), { room: r, bed: '' })
  assert.deepEqual(splitDormitoryRoom(null), { room: '', bed: '' })
})
test('同寮房不同床位合成一組，依床位數字排序；未分配放最後', () => {
  const groups = groupMembersByDormitory([
    member('a', '中智寮514-10'), member('b', null), member('c', '中智寮514-2'),
    member('d', '中智寮214-2'), member('e', '中智寮514-1'),
  ])
  assert.deepEqual(groups.map(g => g.label), ['中智寮214（1人）', '中智寮514（3人）', '未分配（1人）'])
  assert.deepEqual(groups[1].members.map(m => m.registration_id), ['e', 'c', 'a'])
})
test('房號相同但寮區不同，不會合併', () => {
  assert.equal(groupMembersByDormitory([member('a', '中智寮102-1'), member('b', '西覺苑102-1')]).length, 2)
})

console.log('')
console.log('=== 寮區分組：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
