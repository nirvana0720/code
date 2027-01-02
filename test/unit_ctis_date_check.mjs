// 職責：CTIS 時間設定日期警告的純邏輯單元測試（不連線 Supabase，全部假資料）
// 執行：node test/run_unit.mjs
import assert from 'node:assert/strict'
import { farFromEventDates } from '../src/lib/ctis/ctisDateCheck.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) } catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const event = { date_start: '2027-01-15', date_end: '2027-01-17' }
const ts = (arrive, leave) => ({ default: { arrive_date: arrive, leave_date: leave } })

test('年份選錯：列出是哪一項、早幾天', () => {
  assert.deepEqual(farFromEventDates(ts('2026-01-15', '2027-01-17'), event), [{ label: '其他人抵寺日期', date: '2026-01-15', days: -365 }])
})
test('月份選錯、晚太多：從結束日算', () => {
  assert.deepEqual(farFromEventDates({ shuttle: { leave_date: '2027-02-17' } }, event), [{ label: '精舍車離寺日期', date: '2027-02-17', days: 31 }])
})
test('提前或延後 7 天內、活動期間、空白都不提醒；第 8 天才提醒', () => {
  assert.deepEqual(farFromEventDates(ts('2027-01-08', '2027-01-24'), event), [])
  assert.deepEqual(farFromEventDates(ts('2027-01-16', ''), event), [])
  assert.deepEqual(farFromEventDates(ts('2027-01-07', '2027-01-25'), event).map(i => i.days), [-8, 8])
})
test('單日活動沒有結束日、活動沒有日期、沒有設定都不會出錯', () => {
  assert.deepEqual(farFromEventDates(ts('2027-01-15', '2027-01-15'), { date_start: '2027-01-15' }), [])
  assert.deepEqual(farFromEventDates(ts('2026-01-15', ''), {}), [])
  assert.deepEqual(farFromEventDates(null, event), [])
})

console.log(`\nCTIS 日期警告：${pass} 通過，${fail} 失敗`)
if (fail > 0) process.exitCode = 1
