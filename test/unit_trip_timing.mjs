// 職責：排車頁「提前出發／延後回程」自動判斷的單元測試（純函式，不連網路；資料皆為假資料）
import assert from 'node:assert/strict'
import { regTiming, carTiming, splitGroupsByTiming } from '../src/lib/tripTiming.js'
import { getPreArriveInfo, getLateReturnInfo, getEffectivePreArrive } from '../src/lib/checkinHelpers.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const event = { date_start: '2026-12-31', date_end: '2027-01-01' }
const reg = (id, answers = {}, extra = {}) => ({ registration_id: id, answers, ...extra })

test('掛單日期或預計到達時間早於活動 → 提前；跨年延後也判得出來', () => {
  assert.equal(regTiming(reg('a', { stay_start: '2026-12-30' }), 'up', event).label, '12/30 提前出發')
  assert.equal(regTiming(reg('b', { arrive_time: '2026-12-30T17:00' }), 'up', event).label, '12/30 提前出發')
  assert.equal(regTiming(reg('c', { leave_time: '2027-01-02T07:00' }), 'down', event).label, '1/2 延後回程')
})
test('活動當天來回、沒填日期 → 不標', () => {
  for (const dir of ['up', 'down']) {
    assert.equal(regTiming(reg('a', { stay_start: '2026-12-31', stay_end: '2027-01-01' }), dir, event), null)
    assert.equal(regTiming(reg('b'), dir, event), null)
  }
})
test('年份打錯（差超過 30 天）→ 標請確認，不把整車當提前', () => {
  const r = reg('a', { stay_end: '2017-01-01' })
  assert.deepEqual(regTiming(r, 'up', event), { date: '2017-01-01', suspicious: true, label: '日期 2017/01/01 請確認' })
  assert.equal(carTiming([r], 'up', event), null)
})
test('小車任一人提前 → 整車提前；手動勾選也算；都沒有 → null', () => {
  const early = reg('a', { stay_start: '2026-12-30' })
  assert.deepEqual(carTiming([reg('d'), early], 'up', event), { auto: true, label: '12/30 提前出發' })
  assert.deepEqual(carTiming([reg('d')], 'up', event, true), { auto: false, label: '提前出發' })
  assert.equal(carTiming([reg('d')], 'up', event), null)
  assert.equal(carTiming([early, reg('b', { stay_start: '2026-12-29' })], 'up', event).label, '12/29、12/30 提前出發')
})
test('分區：提前的在前、車號維持原編號；沒有人提前時不出現標題', () => {
  const groups = [
    { key: 'g1', allMembers: [reg('a')] },
    { key: 'g2', allMembers: [reg('b', { stay_start: '2026-12-30' })] },
    { key: 'g3', allMembers: [reg('c')] },
  ]
  const s = splitGroupsByTiming(groups, 'up', event)
  assert.deepEqual(s.map(x => x.title), ['🚀 提前出發', '🚗 當天出發'])
  assert.deepEqual(s.map(x => x.dates), ['12/30', '12/31'])
  assert.deepEqual(splitGroupsByTiming(groups, 'up', { ...event, multi_day_transport: true }).map(x => x.dates), ['12/30', ''])
  assert.deepEqual(splitGroupsByTiming(groups, 'up', event, { g1: true }).map(x => [x.rows.length, x.dates]), [[2, '12/30'], [1, '12/31']])
  assert.deepEqual(s.map(x => x.rows.map(r => r.idx)), [[1], [0, 2]])
  const down = splitGroupsByTiming(groups, 'down', event)
  assert.deepEqual(down.map(x => x.title), [null])
  assert.deepEqual(down[0].rows.map(r => r.idx), [0, 1, 2])
})
test('領隊報到頁原本的文字不變', () => {
  assert.equal(getPreArriveInfo({ stay_start: '2026-12-30' }, event.date_start), '12月30日已出發')
  assert.equal(getLateReturnInfo({ stay_end: '2027-01-02' }, event.date_end), '1月2日才回程')
  assert.equal(getPreArriveInfo(null, event.date_start), null)
  assert.equal(getPreArriveInfo({ stay_start: '2026-12-31' }, event.date_start), null)
  const m = (id, answers) => ({ registration_id: id, registrations: { answers } })
  const car = { car_type: 'small', car_members: [m('d', {}), m('p', { stay_start: '2026-12-30' })] }
  assert.equal(getEffectivePreArrive(car.car_members[0], car, event.date_start), '12月30日已出發')
})

console.log('')
console.log('=== 提前／延後判斷：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
