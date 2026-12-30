// 職責：坡務表「出坡時間／報到時間」讀取的單元測試（純函式；資料皆為假資料，排法比照山上實際的表）
import assert from 'node:assert/strict'
import { parseSessionTimes } from '../src/lib/choreSessionTimes.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const FULL = { am_work: '08:45~11:30', am_checkin: '08:30', pm_work: '14:00~17:00', pm_checkin: '13:50' }
const read = rows => parseSessionTimes([...rows, ['序', '精舍']], rows.length)

test('山上的排法：兩個標題同一列，上午、下午各一列', () => {
  assert.deepEqual(read([
    ['致 精舍住持法師'], [],
    ['出坡時間', '', '', '', '報到時間', '', ''],
    ['上午', '', '08:45~11:30', '', '08:30:00', '', ''],
    ['下午', '', '14:00~17:00', '', '13:50:00', '', ''],
  ]), FULL)
})
test('只有下午、或標題左右對調，也讀得對', () => {
  assert.deepEqual(read([['出坡時間', '', '', '', '報到時間'], ['下午', '', '14:00~17:00', '', '13:50']]),
    { am_work: '', am_checkin: '', pm_work: '14:00~17:00', pm_checkin: '13:50' })
  assert.deepEqual(read([['', '報到時間', '出坡時間'], ['上午', '08:30', '08:45~11:30'], ['下午', '13:50', '14:00~17:00']]), FULL)
})
test('少填報到時間時留空白，不會拿出坡時間來填', () => {
  assert.deepEqual(read([['出坡時間', '', '報到時間'], ['上午', '08:45~11:30', ''], ['下午', '14:00~17:00', '']]),
    { am_work: '08:45~11:30', am_checkin: '', pm_work: '14:00~17:00', pm_checkin: '' })
})
test('原本支援的排法不變：時間接在標籤同一列', () => {
  assert.deepEqual(read([['出坡時間', '上午 08:45~11:30', '下午 14:00~17:00'], ['報到時間', '上午 08:30', '下午 13:50']]), FULL)
  assert.deepEqual(read([['出坡時間', '08:45~11:30', '14:00~17:00'], ['報到時間', '08:30:00', '13:50:00']]), FULL)
})
test('沒有時間說明時全部空白', () => {
  assert.deepEqual(read([['坡務表']]), { am_work: '', am_checkin: '', pm_work: '', pm_checkin: '' })
})

console.log('')
console.log('=== 坡務表時間讀取：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
