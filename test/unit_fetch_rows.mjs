// 職責：分批讀取與頁面暫存的純邏輯單元測試（不連線 Supabase，全部假資料）
// 執行：node test/run_unit.mjs
import assert from 'node:assert/strict'
import { fetchAllRows, fetchByIds, idBatches, sortByTimeDesc } from '../src/lib/api/fetchRows.js'
import { readPageCache, writePageCache, clearPageCache } from '../src/lib/pageCache.js'

let pass = 0, fail = 0
async function test(name, fn) {
  try { await fn(); pass++; console.log('✅ ' + name) } catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const rows = n => Array.from({ length: n }, (_, i) => i)
// 模仿 Supabase：不管要幾筆，一次最多給 1000 筆
const db = (all, log = []) => async (from, to) => { log.push(from); return { data: all.slice(from, Math.min(to + 1, from + 1000)), error: null } }

await test('0、999、1000、1001、2500 筆都讀得齊，順序不變', async () => {
  for (const n of [0, 999, 1000, 1001, 2500]) assert.deepEqual((await fetchAllRows(db(rows(n)))).data, rows(n))
})
await test('不到 1000 筆只查一次，不會變慢', async () => {
  const log = []
  await fetchAllRows(db(rows(241), log))
  assert.deepEqual(log, [0])
})
await test('中途有一批失敗 → 整個失敗，不回傳一半', async () => {
  const r = await fetchAllRows(async from => (from === 0 ? { data: rows(1000), error: null } : { data: null, error: { message: 'x' } }))
  assert.deepEqual(r, { data: null, error: { message: 'x' } })
})
await test('用編號查：去重、去空白、每批 100 個，全部合併；空清單不查', async () => {
  const ids = [...rows(1250).map(i => 'r' + i), 'r1', null, '']
  const sizes = []
  const r = await fetchByIds(ids, async b => { sizes.push(b.length); return { data: b, error: null } })
  assert.equal(r.data.length, 1250)
  assert.equal(Math.max(...sizes), 100)
  assert.equal(idBatches(ids).length, 13)
  let called = false
  assert.deepEqual((await fetchByIds([], async () => { called = true })).data, [])
  assert.equal(called, false)
})
await test('用編號查：有一批失敗 → 整個失敗', async () => {
  const r = await fetchByIds(rows(250).map(i => 'r' + i), async b => (b[0] === 'r100' ? { data: null, error: { message: 'x' } } : { data: b, error: null }))
  assert.equal(r.data, null)
})
await test('時間新到舊，小數位數不同也排對；沒有時間的最前', () => {
  const r = sortByTimeDesc([{ t: '2027-01-01T00:00:00+00:00' }, { t: '2027-01-01T00:00:00.5+00:00' }, { t: null }], 't')
  assert.deepEqual(r.map(x => x.t), [null, '2027-01-01T00:00:00.5+00:00', '2027-01-01T00:00:00+00:00'])
})
await test('頁面暫存：30 分鐘內讀得到、過期讀不到、清空後讀不到', () => {
  writePageCache('k', [1], 0)
  assert.deepEqual(readPageCache('k', 30 * 60000), [1])
  assert.equal(readPageCache('k', 30 * 60000 + 1), undefined)
  clearPageCache()
  assert.equal(readPageCache('k', 0), undefined)
})

console.log(`\n分批讀取與暫存：${pass} 通過，${fail} 失敗`)
if (fail > 0) process.exitCode = 1
