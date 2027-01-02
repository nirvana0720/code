// 職責：CTIS 車程與出發時間的純邏輯單元測試（不連線 Supabase，全部假資料）
// 執行：node test/run_unit.mjs
import assert from 'node:assert/strict'
import { departBefore, minutesText, normMinutes, toMinutes, withTravelDefault } from '../src/lib/ctis/ctisTravel.js'
import { computeTimes } from '../src/lib/ctis/ctisTimes.js'
import { buildCtisRows } from '../src/lib/ctis/ctisBuildRows.js'
import { validateCtisRows } from '../src/lib/ctis/ctisValidate.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) } catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const timeSettings = {
  shuttle: { depart_date: '2027-02-06', depart_time: '06:00', arrive_date: '2027-02-06', arrive_time: '09:00', leave_date: '2027-02-07', leave_time: '16:00' },
  default: { travel_minutes: 150, arrive_date: '2027-02-06', arrive_time: '10:00', leave_date: '2027-02-07', leave_time: '17:00' },
}
const go = (answers, ctx = {}) => {
  const t = computeTimes({ registration_id: 'r1', answers }, { timeSettings, ...ctx })
  return [`${t.depart_date} ${t.depart_time}`.trim(), `${t.arrive_date} ${t.arrive_time}`, `${t.leave_date} ${t.leave_time}`]
}

test('車程換算：兩格轉分鐘、白話、超出範圍與空白', () => {
  assert.deepEqual([toMinutes('2', '30'), toMinutes('', '45'), toMinutes('0', '0'), toMinutes('', ''), toMinutes('2', '60'), toMinutes('-1', '')], [150, 45, 0, null, null, null])
  assert.deepEqual([minutesText(150), minutesText(120), minutesText(45), minutesText(0), minutesText(null)], ['2 小時 30 分', '2 小時', '45 分', '0 分', ''])
  assert.deepEqual([normMinutes(''), normMinutes('150'), normMinutes(1440)], [null, 150, null])
})
test('往前推會跨日；沒填車程或沒有時間 → 空白', () => {
  assert.deepEqual(departBefore({ date: '2027-03-01', time: '01:00' }, 150), { date: '2027-02-28', time: '22:30' })
  assert.deepEqual(departBefore({ date: '2027-03-01', time: '01:00' }, null), { date: '', time: '' })
  assert.deepEqual(departBefore({ date: '2027-03-01', time: '' }, 150), { date: '', time: '' })
})
test('沒搭精舍車：沒填用預設、有填用自己的，出發都往前推車程', () => {
  assert.deepEqual(go({}, { upKind: 'small' }), ['2027-02-06 07:30', '2027-02-06 10:00', '2027-02-07 17:00'])
  assert.deepEqual(go({ arrive_time: '2027-02-05T15:00' }, { upKind: 'small' }).slice(0, 2), ['2027-02-05 12:30', '2027-02-05 15:00'])
})
test('搭當天精舍車：就算自己填了時間，也一律用精舍車的', () => {
  const own = { arrive_time: '2027-02-06T10:30', leave_time: '2027-02-07T15:00' }
  const want = ['2027-02-06 06:00', '2027-02-06 09:00', '2027-02-07 16:00']
  assert.deepEqual(go(own, { upKind: 'large', downKind: 'large' }), want)
  assert.deepEqual(go(own, { upKind: 'large', downKind: 'large', upCarDate: '2027-02-06', downCarDate: '2027-02-07' }), want)
})
test('去程、回程分開看', () => {
  assert.deepEqual(go({ leave_time: '2027-02-07T15:00' }, { upKind: 'large', downKind: 'small' }), ['2027-02-06 06:00', '2027-02-06 09:00', '2027-02-07 15:00'])
})
test('搭其他日期的精舍車：用自己填的，出發往前推（已排車看車的日期，沒排車看自己填的日期）', () => {
  const own = { arrive_time: '2027-02-05T14:00' }
  const want = ['2027-02-05 11:30', '2027-02-05 14:00']
  assert.deepEqual(go(own, { upKind: 'large', upCarDate: '2027-02-05' }).slice(0, 2), want)
  assert.deepEqual(go(own, { upKind: 'large' }).slice(0, 2), want)
  assert.deepEqual(go(own, { upKind: 'large', upCarDate: '2027-02-06' }).slice(0, 2), ['2027-02-06 06:00', '2027-02-06 09:00'])
})
test('精舍預設：活動沒填才帶入，已填的（包括 0）不動', () => {
  assert.equal(withTravelDefault({ default: {} }, 150).default.travel_minutes, 150)
  assert.equal(withTravelDefault({ default: { travel_minutes: 0 } }, 150).default.travel_minutes, 0)
  assert.equal(withTravelDefault({ default: {} }, null).default.travel_minutes, null)
})
test('整張表：排車日期有帶進去；出發空白時標紅，模板沒寫必填也一樣', () => {
  const columns = [['出發日', 'depart_date'], ['出發時', 'depart_time']].map(([header, calc]) => ({ header, rule: {}, mapping: { kind: 'calc', calc } }))
  const registrations = ['1', '2'].map(n => ({ registration_id: n, student_id: '10000000' + n, answers: n === '1' ? { arrive_time: '2027-02-05T14:00' } : {} }))
  const cars = [{ car_type: 'large', direction: 'up', service_date: '2027-02-05', car_members: [{ registration_id: '1' }] }]
  const run = ts => {
    const b = buildCtisRows({ event: { date_start: '2027-02-06' }, columns, registrations, cars, timeSettings: ts })
    return validateCtisRows(b.columns, b.exportable).rows.map(r => r.cells.map(c => c.level || c.value))
  }
  assert.deepEqual(run(timeSettings), [['2027-02-05', '11:30'], ['2027-02-06', '07:30']])
  assert.deepEqual(run({ ...timeSettings, default: { ...timeSettings.default, travel_minutes: null } })[1], ['red', 'red'])
})

console.log(`\nCTIS 車程：${pass} 通過，${fail} 失敗`)
if (fail > 0) process.exitCode = 1
