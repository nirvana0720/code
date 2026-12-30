// 職責：新增活動「地點標籤」預設值的單元測試（純函式）
import assert from 'node:assert/strict'
import { locationTagOptions, resolveLocationTag } from '../src/lib/locationTag.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
test('沒選過：精舍活動→精舍，外出活動→中台', () => {
  assert.equal(resolveLocationTag({ location_tag: '', event_type: 'temple' }), 'puyi')
  assert.equal(resolveLocationTag({ location_tag: '', event_type: 'mountain' }), 'zhongtai')
})
test('自己選過的不會被活動類型蓋掉', () => {
  assert.equal(resolveLocationTag({ location_tag: 'tianxiang', event_type: 'temple' }), 'tianxiang')
  assert.equal(resolveLocationTag({ location_tag: 'zhongtai', event_type: 'temple' }), 'zhongtai')
})
test('選項代號齊全，精舍顯示自己的名稱', () => {
  const o = locationTagOptions('測試精舍')
  assert.deepEqual(o.map(x => x.value), ['zhongtai', 'tianxiang', 'puyi', 'other'])
  assert.equal(o[2].label, '📍 測試精舍')
})

console.log('')
console.log('=== 地點標籤：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
