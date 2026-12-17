// 職責：資料庫版本提醒（src/lib/dbVersion.js、src/config/dbRequired.js）的單元測試，
//       並檢查「網站需要的項次」與 sql/ 文件一致，避免新增 SQL 時漏改其中一處。
// 執行：node test/run_unit.mjs（或雙擊 run_unit.bat）

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { buildDbVersionMessage } from '../src/lib/dbVersion.js'
import { DB_REQUIRED } from '../src/config/dbRequired.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) }
  catch (e) { fail++; console.log('❌ ' + name); console.log('   ' + e.message) }
}
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const REQ = { REQUIRED: 100, FILES: { 98: 'a.sql', 99: 'b.sql', 100: 'c.sql' } }

test('版本相等 → 不提醒', () => assert.equal(buildDbVersionMessage(100, REQ), null))
test('資料庫較新 → 不提醒', () => assert.equal(buildDbVersionMessage(101, REQ), null))
test('缺一項 → 只列那一項', () => {
  const m = buildDbVersionMessage(99, REQ)
  assert.match(m, /第 100 項 c\.sql/); assert.doesNotMatch(m, /b\.sql/)
})
test('缺多項 → 依序全部列出', () => assert.match(buildDbVersionMessage(97, REQ), /第 98 項 a\.sql、第 99 項 b\.sql、第 100 項 c\.sql/))
test('讀不到或格式不對 → 提醒無法確認', () => {
  for (const v of [null, undefined, '98', NaN]) assert.match(buildDbVersionMessage(v, REQ), /無法確認/)
})
test('檔名對照缺漏 → 仍列出項次', () => assert.match(buildDbVersionMessage(99, { REQUIRED: 100 }), /第 100 項。/))
test('沒有設定需要的項次 → 不提醒', () => assert.equal(buildDbVersionMessage(1, undefined), null))

test('REQUIRED＝MIGRATION_ORDER.md 與 check_migration_version.sql 的最大項次', () => {
  const max = (text, re) => Math.max(...[...text.matchAll(re)].map(m => Number(m[1])))
  assert.equal(max(read('sql/MIGRATION_ORDER.md'), /^\| (\d+) \|/gm), DB_REQUIRED.REQUIRED)
  assert.equal(max(read('sql/check_migration_version.sql'), /^ {2}\((\d+),/gm), DB_REQUIRED.REQUIRED)
})
test('第 98 項起每一項都有檔名，且 SQL 檔與 full_setup 都會記錄版本號', () => {
  const full = read('sql/full_setup_all_in_one.sql')
  for (let n = 98; n <= DB_REQUIRED.REQUIRED; n++) {
    const file = DB_REQUIRED.FILES[n]
    assert.ok(file, `FILES 缺第 ${n} 項`)
    const mark = n === 98 ? 'VALUES (1, 98)' : `set_signup_db_version(${n})`
    assert.ok(read('sql/' + file).includes(mark), `${file} 沒有記錄版本號`)
    assert.ok(full.includes(mark), `full_setup 沒有記錄第 ${n} 項版本號`)
  }
})

console.log(`\ndbVersion：${pass} 通過，${fail} 失敗`)
if (fail > 0) process.exitCode = 1
