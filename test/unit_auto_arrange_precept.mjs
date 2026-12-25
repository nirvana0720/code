// 職責：自動排車「皈戒專車」與補位、同一人不重複排車的單元測試（純函式；資料皆為假資料）
import assert from 'node:assert/strict'
import autoArrange from '../src/lib/autoArrange.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const s = (id, cls, precept, extra = {}) => ({
  registration_id: id, student_id: id, students: { name: '測試' + id, student_classes: [{ class_name: cls, group_name: '1組' }] },
  answers: { transport_up: '搭精舍車（大車）', precept_level: precept, ...extra },
})
const guest = (id, host) => ({ registration_id: id, student_id: null, host_student_id: host, answers: { guest_name: '訪客' + id, transport_up: '搭精舍車（大車）' } })
const rel = (...ids) => ({ name: '組', relationship_members: ids.map(student_id => ({ student_id })) })
const run = (people, cars, seats, groups, opt) => {
  const r = autoArrange(people, cars, seats, groups, opt)
  const all = r.cars.flatMap(c => c.members)
  assert.equal(all.length, new Set(all).size, '同一人不可出現在兩台車')
  return r
}
const members = r => r.cars.map(c => [...c.members].sort().join(','))
const ONLY = { groupPrecept: true }, FILL = { groupPrecept: true, fillPrecept: true }

test('專車兩台：交錯報名的兩班各自同車', () => {
  const people = ['a1', 'b1', 'a2', 'b2', 'a3', 'b3'].map(id => s(id, id[0] + '班', '三皈'))
  assert.deepEqual(members(run(people, 3, 3, [], ONLY)), ['a1,a2,a3', 'b1,b2,b3', ''])
})
test('專車兩台：親友與關係連結不拆開，也沒有多餘警示', () => {
  const r = run([s('a1', 'a班', '五戒'), s('b1', 'b班', '三皈'), guest('g', 'a1')], 2, 2, [], ONLY)
  assert.deepEqual(members(r), ['a1,g', 'b1'])
  assert.equal(r.warnings.length, 0)
  const r2 = run([s('a1', 'a班', '五戒'), s('b1', 'b班', '三皈'), s('c1', 'c班', '無')], 2, 2, [rel('a1', 'c1')], ONLY)
  assert.deepEqual(members(r2), ['a1,c1', 'b1'])
})
test('沒開補位：專車不給別人坐；開補位：同班的人整班坐得下就補進去', () => {
  const people = [s('a1', 'a班', '五戒'), s('a2', 'a班', '無'), s('b1', 'b班', '無'), s('b2', 'b班', '無')]
  assert.deepEqual(members(run(people, 2, 3, [], ONLY)), ['a1', 'a2,b1,b2'])
  assert.deepEqual(members(run(people, 2, 3, [], FILL)), ['a1,a2', 'b1,b2'])
})
test('只有一台車：開補位後全部排得進去', () => {
  const people = [s('a1', 'a班', '五戒'), s('b1', 'b班', '無'), guest('g', 'b1')]
  assert.deepEqual(members(run(people, 1, 10, [], FILL)), ['a1,b1,g'])
  assert.deepEqual(members(run(people, 1, 10, [], ONLY)), ['a1'])
})
test('同一人不會排進兩台車：關係連結含皈戒學員、或同時在兩個群組', () => {
  run([s('a1', 'a班', '三皈'), s('b1', 'b班', '無'), s('c1', 'c班', '無')], 2, 5, [rel('a1', 'b1')], ONLY)
  const r = run([s('a1', 'a班', '無'), s('b1', 'b班', '無'), s('c1', 'c班', '無')], 2, 5, [rel('a1', 'b1'), rel('b1', 'c1')], {})
  assert.ok(r.cars.some(c => c.members.length === 3))
})

console.log('')
console.log('=== 皈戒專車：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
