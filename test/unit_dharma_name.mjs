// 職責：法名的純邏輯單元測試（不連線 Supabase，全部假資料）
// 執行：node test/run_unit.mjs
import assert from 'node:assert/strict'
import * as XLSX from '@e965/xlsx'
import { upgradeDharmaColumns, upgradeDharmaMemory } from '../src/lib/ctis/ctisDharma.js'
import { buildCtisRows } from '../src/lib/ctis/ctisBuildRows.js'
import { parseZhongtaiSheet } from '../src/lib/rosterSheet.js'

let pass = 0, fail = 0
function test(name, fn) {
  try { fn(); pass++; console.log('✅ ' + name) } catch (e) { fail++; console.log('❌ ' + name + '\n   ' + e.message) }
}
const D = { kind: 'student', source: 'dharma_name' }
const wbOf = aoa => ({ SheetNames: ['a'], Sheets: { a: XLSX.utils.aoa_to_sheet(aoa) } })

test('舊設定「法名＝留空」改成帶入；其他留空欄、已改成師父填的不動', () => {
  const r = upgradeDharmaColumns([{ header: '法名', mapping: { kind: 'blank' } }, { header: '異動備註', mapping: { kind: 'blank' } }, { header: '法名', mapping: { kind: 'manual' } }])
  assert.deepEqual(r.map(c => c.mapping), [D, { kind: 'blank' }, { kind: 'manual' }])
  assert.deepEqual(upgradeDharmaMemory([{ norm_header: '法名', mapping: { kind: 'blank' } }, { norm_header: '搭車', mapping: { kind: 'blank' } }]).map(m => m.mapping), [D, { kind: 'blank' }])
})
test('CTIS 匯出：學員、A 開頭學員、填了學編的親友都帶法名；沒有的留空', () => {
  const columns = [{ header: '法名', rule: {}, mapping: D }]
  const registrations = [
    { registration_id: 'r1', student_id: '100000001', answers: {} },
    { registration_id: 'r2', student_id: 'A116001', answers: {}, students: { ctis_student_id: '100000009' } },
    { registration_id: 'r3', student_id: null, answers: { guest_name: '訪範例' } },
    { registration_id: 'r4', student_id: '100000004', answers: {} },
  ]
  const overrides = [{ registration_id: 'r3', norm_header: '學員編號', value: '100000003' }]
  const dharmaNames = { 100000001: '傳一', A116001: '傳二', 100000003: '傳三' }
  const b = buildCtisRows({ columns, registrations, overrides, dharmaNames })
  assert.deepEqual(b.rows.map(r => r.cells[0].value), ['傳一', '傳二', '傳三', ''])
  assert.equal(buildCtisRows({ columns, registrations }).rows[0].cells[0].value, '')
})
test('上課紀錄：讀得到法名，範例列跳過；沒有法名欄的檔案照常匯入', () => {
  const head = ['學員編號\n(系統產生，請勿刪除)', '姓名\n(必填)', '法名\n(只顯示不匯入)', '性別\n(只顯示不匯入)', '組別\n(只顯示不匯入)', '組號\n(只顯示不匯入)', '04/22']
  const r = parseZhongtaiSheet(wbOf([['上課紀錄匯入名單'], head, ['1', '範例', '法', '男', 1, 1, 'V'], ['100000001', '測試甲', ' 傳一 ', '女', 1, 2, 'V'], ['100000002', '測試乙', '', '男', 0, '', '']]))
  assert.deepEqual(r.students, [{ student_id: '100000001', name: '測試甲', group_name: '女1組', dharma_name: '傳一' }, { student_id: '100000002', name: '測試乙', group_name: null, dharma_name: '' }])
  const no = parseZhongtaiSheet(wbOf([['學員編號', '姓名'], ['100000001', '測試甲']]))
  assert.deepEqual(no.students, [{ student_id: '100000001', name: '測試甲', group_name: null, dharma_name: '' }])
})

console.log(`\n法名：${pass} 通過，${fail} 失敗`)
if (fail > 0) process.exitCode = 1
