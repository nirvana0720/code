// 職責：排坡頁坡務顯示名稱的單元測試（純函式；資料皆為假資料）
import assert from 'node:assert/strict'
import { choreLabels } from '../src/lib/choreLabel.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const names = rows => Object.values(choreLabels(rows.map(([unit, work_content, location], i) => ({ chore_id: 'c' + i, unit, work_content, location }))))

test('同單位不同內容：看得出是哪一項，不加地點', () => {
  assert.deepEqual(names([['客寮管理', '掃公共區', '甲樓'], ['客寮管理', '退單掃寮', '乙樓'], ['環保組', '資源分類', '環保站']]),
    ['客寮管理－掃公共區', '客寮管理－退單掃寮', '環保組－資源分類'])
})
test('單位和內容都一樣：只有那幾項加地點', () => {
  assert.deepEqual(names([['客寮管理', '掃公共區', '甲樓'], ['客寮管理', '掃公共區', '乙樓'], ['客寮管理', '退單掃寮', '丙樓']]),
    ['客寮管理－掃公共區（甲樓）', '客寮管理－掃公共區（乙樓）', '客寮管理－退單掃寮'])
})
test('連地點都一樣或沒填：加第幾項，名稱不會重複', () => {
  assert.deepEqual(names([['大寮', '洗菜', '後門'], ['大寮', '洗菜', '後門'], ['大寮', '洗菜', '']]),
    ['大寮－洗菜（後門）第 1 項', '大寮－洗菜（後門）第 2 項', '大寮－洗菜'])
})
test('缺單位、缺內容、儲存格換行、沒有坡務', () => {
  assert.deepEqual(names([['', '搬物資', ''], ['庫房', null, ''], [null, null, null], ['客寮\n管理', '掃寮', '']]),
    ['搬物資', '庫房', '（未命名坡務）', '客寮 管理－掃寮'])
  assert.deepEqual(choreLabels([]), {})
  assert.deepEqual(choreLabels(undefined), {})
})

console.log('')
console.log('=== 坡務顯示名稱：' + pass + ' 過、' + fail + ' 沒過 ===')
if (fail > 0) process.exitCode = 1
