// 職責：CTIS 匯出第 3 批（預覽與匯出、需手動報名、欄位對應畫面調整）純邏輯單元測試（不連線 Supabase）
// 對象：src/lib/ctis/ctisPreview.js、ctisSuggest.js（sameMapping／withEditedFlag／dropInvalidOneIfAnswered）、
//       ctisBuildRows.js（overrideKey）、src/config/ctisRules.js（各餐預設時間）、src/lib/templateFromEvent.js（toTemplateCtisColumns）
// 執行：node test/run_unit.mjs（或雙擊 run_unit.bat）

import assert from 'node:assert/strict'
import {
  toHalfWidth, normalizeCtisIdInput, namesDiffer, cellReasonTexts, previewSummary, filterProblemRows,
  manualReason, hostLabel, manualListText, guestCtisIdConflict, regIdsToMarkCtisRegistered,
} from '../src/lib/ctis/ctisPreview.js'
import {
  suggestMapping, sameMapping, withEditedFlag, allowsOneIfAnswered, dropInvalidOneIfAnswered,
} from '../src/lib/ctis/ctisSuggest.js'
import { buildCtisRows, overrideKey, overrideAction } from '../src/lib/ctis/ctisBuildRows.js'
import { validateCtisRows, RED } from '../src/lib/ctis/ctisValidate.js'
import { parseNoteRule } from '../src/lib/ctis/ctisNoteRule.js'
import { withDefaultTimeSettings } from '../src/lib/ctis/ctisTimes.js'
import { DEFAULT_MEAL_TIMES, defaultTimeSettings } from '../src/config/ctisRules.js'
import { toTemplateCtisColumns } from '../src/lib/templateFromEvent.js'

let pass = 0, fail = 0
function test(name, fn) {
  try {
    fn()
    pass++
    console.log('✅ ' + name)
  } catch (e) {
    fail++
    console.log('❌ ' + name)
    console.log('   ' + e.message)
  }
}

const event = { event_id: 'e1', name: '116年臘八', date_start: '2027-01-15', date_end: '2027-01-16', needs_mountain_approval: true }
const fields = [{ field_key: 'identity', field_label: '身分別', field_type: 'radio', options: ['學員', '義工', '法師'] }]

// ── 早齋預設時間 ─────────────────────────────────────────────
test('早齋預設 06:00，午齋 11:30、藥石 17:30 不變', () => {
  assert.deepEqual(DEFAULT_MEAL_TIMES, { breakfast: '06:00', lunch: '11:30', dinner: '17:30' })
  assert.equal(defaultTimeSettings().meals.breakfast, '06:00')
  assert.equal(withDefaultTimeSettings({}).meals.breakfast, '06:00')
  assert.equal(withDefaultTimeSettings({ meals: { breakfast: '06:30' } }).meals.breakfast, '06:30', '已存的時間不被蓋掉')
})

// ── 學編輸入 ─────────────────────────────────────────────────
test('學編輸入：全形轉半形、去頭尾空白、轉大寫', () => {
  assert.equal(toHalfWidth('Ａ１２３'), 'A123')
  assert.deepEqual(normalizeCtisIdInput('  ａ１２３４５６７８　'), { value: 'A12345678', error: null })
  assert.deepEqual(normalizeCtisIdInput('a12345678'), { value: 'A12345678', error: null })
})
test('學編輸入：含中文、中間有空白、空白 → 擋下', () => {
  assert.match(normalizeCtisIdInput('A123王').error, /中文/)
  assert.match(normalizeCtisIdInput('A123 456').error, /空白/)
  assert.match(normalizeCtisIdInput('A123　456').error, /空白/)
  assert.match(normalizeCtisIdInput('   ').error, /請填入/)
  assert.match(normalizeCtisIdInput('A12#45').error, /英文字母和數字/)
})
test('姓名比對忽略空白', () => {
  assert.equal(namesDiffer('王 小明', '王小明'), false)
  assert.equal(namesDiffer('王小明', '王曉明'), true)
})

// ── 紅黃原因白話 ─────────────────────────────────────────────
test('紅格原因：條件必填寫成「身分別是義工，護持起日必填」', () => {
  const col = { header: '護持起日', rule: parseNoteRule('身分別1為義工時必填，日期格式 YYYY-MM-DD') }
  assert.deepEqual(cellReasonTexts({ reasons: [RED.REQUIRED_IF] }, col), ['身分別是義工，護持起日必填'])
  assert.deepEqual(cellReasonTexts({ reasons: [RED.DATE] }, col), ['護持起日要填日期，格式像 2027-01-15'])
})
test('紅格原因：允許清單列出選項；黃格原因照原文', () => {
  const col = { header: '身分別1', rule: parseNoteRule('必填；法師/信眾/義工') }
  assert.deepEqual(cellReasonTexts({ reasons: [RED.ALLOWED] }, col), ['身分別1只能填：法師、信眾、義工'])
  assert.deepEqual(cellReasonTexts({ reasons: ['姓名由系統拆開，請確認'] }, col), ['姓名由系統拆開，請確認'])
  assert.deepEqual(cellReasonTexts({ reasons: [] }, col), [])
})

// ── 預覽組表＋統計＋手改格 ───────────────────────────────────
const columns = [
  { header: 'No', rule: parseNoteRule(''), mapping: { kind: 'student', source: 'seq' } },
  { header: '學員編號', rule: parseNoteRule('必填'), mapping: { kind: 'student', source: 'student_id' } },
  { header: '姓名', rule: parseNoteRule('必填'), mapping: { kind: 'student', source: 'name' } },
  { header: '身分別1', rule: parseNoteRule('必填；法師/信眾/義工'), mapping: { kind: 'field', fieldKey: 'identity', optionMap: { 學員: '信眾', 義工: '義工', 法師: '法師' } } },
  { header: '01/15(五)早齋', rule: parseNoteRule('需填1'), mapping: { kind: 'manual' } },
  { header: '01/16(六)早齋', rule: parseNoteRule('需填1'), mapping: { kind: 'manual' } },
]
const regs = [
  { registration_id: 'r1', student_id: '105018706', answers: { identity: '學員' }, students: { name: '王小明', phone: '0911' }, approval_status: 'registered' },
  { registration_id: 'r2', student_id: null, host_student_id: '105018706', answers: { guest_name: '王大華', guest_phone: '0922', identity: '學員' }, approval_status: 'registered' },
  { registration_id: 'r3', student_id: 'A0001', answers: { identity: '其他' }, students: { name: '李四', ctis_student_id: null }, approval_status: 'approved' },
  { registration_id: 'r4', student_id: '105000001', answers: { identity: '義工' }, students: { name: '陳五', ctis_student_id: null }, approval_status: null },
  { registration_id: 'r5', student_id: '105000002', answers: { identity: '學員' }, students: { name: '林六' }, approval_status: 'ctis_registered' },
]
const overrides = [
  { registration_id: 'r1', norm_header: overrideKey(columns[4]), value: '1', updated_at: '2026-12-08T00:00:00Z' },
]
const built = buildCtisRows({ event, columns, registrations: regs, fields, overrides })
const { rows: vRows } = validateCtisRows(built.columns, built.exportable)

test('手改格的鍵：含日期前綴，多日活動兩欄「早齋」各自存、不互相蓋掉', () => {
  assert.equal(overrideKey({ header: '01/15(五)早齋' }), '01/15(五)早齋')
  assert.equal(overrideKey({ header: ' 學員 編號 ' }), '學員編號')
  const r1 = built.exportable.find(r => r.regId === 'r1')
  assert.equal(r1.cells[4].value, '1')
  assert.equal(r1.cells[4].source, 'override')
  assert.equal(r1.cells[5].value, '')
  assert.notEqual(r1.cells[5].source, 'override')
})
test('手改值跟系統值一樣就清除', () => {
  assert.equal(overrideAction('1', '1'), 'clear')
  assert.equal(overrideAction('', '1'), 'save')
})
test('統計列：可匯出、紅格、黃格、需手動報名', () => {
  const s = previewSummary(vRows, built.manual)
  assert.equal(s.exportable, 3) // r1、r4、r5
  assert.equal(s.manual, 2)     // 親友 r2、A 開頭 r3
  assert.equal(s.yellow, 0)
  assert.equal(s.red, 0)
  const bad = previewSummary([{ cells: [{ level: 'red' }, { level: 'yellow' }, { level: null }] }], [])
  assert.deepEqual(bad, { exportable: 1, red: 1, yellow: 1, manual: 0 })
})
test('只看有問題的列', () => {
  const rows = [{ regId: 'a', level: null }, { regId: 'b', level: 'red' }, { regId: 'c', level: 'yellow' }]
  assert.deepEqual(filterProblemRows(rows, true).map(r => r.regId), ['b', 'c'])
  assert.equal(filterProblemRows(rows, false).length, 3)
})

// ── 需手動報名 ───────────────────────────────────────────────
test('需手動報名：原因、代報者（從本活動報名找姓名）、複製清單一人一行', () => {
  const guest = built.manual.find(r => r.regId === 'r2')
  const aStu = built.manual.find(r => r.regId === 'r3')
  assert.equal(manualReason(guest), '親友，還沒有 CTIS 學編')
  assert.match(manualReason(aStu), /A 開頭學員/)
  assert.equal(hostLabel(guest, regs), '王小明')
  assert.equal(hostLabel(aStu, regs), '')
  assert.equal(hostLabel({ ...guest, hostName: '王小明（代報）' }, regs), '王小明（代報）')
  assert.equal(hostLabel({ ...guest, hostStudentId: '999' }, regs), '999')
  const text = manualListText([guest, aStu], regs)
  assert.deepEqual(text.split('\n'), [
    '王大華　0922　代報：王小明　親友，還沒有 CTIS 學編',
    '李四　（沒有電話）　A 開頭學員（非在籍），還沒有 CTIS 學編',
  ])
})
test('親友填學編：同一學編在本活動已有自己的報名 → 擋下', () => {
  assert.equal(guestCtisIdConflict('105018706', regs, 'r2')?.registration_id, 'r1')
  const withCtis = [...regs, { registration_id: 'r6', student_id: 'A0002', students: { ctis_student_id: 'A77777777' } }]
  assert.equal(guestCtisIdConflict('a77777777', withCtis, 'r2')?.registration_id, 'r6')
  assert.equal(guestCtisIdConflict('A99999999', regs, 'r2'), null)
  assert.equal(guestCtisIdConflict('', regs, 'r2'), null)
})

// ── 匯出後標 CTIS已報名 ─────────────────────────────────────
test('匯出後只標狀態還是「已報名」（或沒填）的人；已核准、未核准、已是 CTIS已報名 不動', () => {
  const rows = [
    { regId: 'a', registration: { approval_status: 'registered' } },
    { regId: 'b', registration: { approval_status: null } },
    { regId: 'c', registration: { approval_status: 'approved' } },
    { regId: 'd', registration: { approval_status: 'rejected' } },
    { regId: 'e', registration: { approval_status: 'ctis_registered' } },
  ]
  assert.deepEqual(regIdsToMarkCtisRegistered(rows), ['a', 'b'])
  assert.deepEqual(regIdsToMarkCtisRegistered(vRows), ['r1', 'r4'])
})

// ── 欄位對應：已手動調整小標、有回答就填 1 ──────────────────
test('sameMapping：不管屬性順序、undefined 當作沒有', () => {
  assert.equal(sameMapping({ kind: 'calc', calc: 'meal', meal: 'lunch' }, { meal: 'lunch', calc: 'meal', kind: 'calc' }), true)
  assert.equal(sameMapping({ kind: 'manual', fixed: undefined }, { kind: 'manual' }), true)
  assert.equal(sameMapping({ kind: 'field', fieldKey: 'a', optionMap: { x: '1' } }, { kind: 'field', fieldKey: 'a', optionMap: { x: '2' } }), false)
})
test('withEditedFlag：改得跟建議不同 → 已手動調整；改回跟建議一樣 → 恢復原本來源', () => {
  const ctx = { memory: [], fields, event }
  const col = { header: '01/15(五)午齋', rule: parseNoteRule('需填1'), mapping: { kind: 'calc', calc: 'meal', meal: 'lunch' }, suggestSource: 'rule' }
  const edited = withEditedFlag(col, { kind: 'manual' }, ctx)
  assert.equal(edited.edited, true)
  assert.deepEqual(edited.mapping, { kind: 'manual' })
  const back = withEditedFlag(edited, { meal: 'lunch', kind: 'calc', calc: 'meal' }, ctx)
  assert.equal(back.edited, false)
  assert.equal(back.suggestSource, 'rule')
  const memCtx = { memory: [{ norm_header: '欲同寮者', mapping: { kind: 'blank' } }], fields, event }
  assert.equal(suggestMapping({ header: '欲同寮者' }, memCtx).source, 'memory')
  const memBack = withEditedFlag({ header: '欲同寮者', mapping: { kind: 'manual' }, edited: true }, { kind: 'blank' }, memCtx)
  assert.deepEqual([memBack.edited, memBack.suggestSource], [false, 'memory'])
})
test('「有回答就填 1」只給「需填1」的欄；其他欄舊設定勾著就自動取消', () => {
  const one = { header: '繞塔', rule: parseNoteRule('需填1'), mapping: { kind: 'field', fieldKey: 'x', oneIfAnswered: true } }
  const text = { header: '欲同寮者', rule: parseNoteRule(''), mapping: { kind: 'field', fieldKey: 'y', oneIfAnswered: true } }
  assert.equal(allowsOneIfAnswered(one), true)
  assert.equal(allowsOneIfAnswered(text), false)
  const out = dropInvalidOneIfAnswered([one, text, { header: '姓名', mapping: { kind: 'student', source: 'name' } }])
  assert.equal(out[0], one, '需填1 的欄不動')
  assert.deepEqual(out[1].mapping, { kind: 'field', fieldKey: 'y' })
  assert.deepEqual(out[2].mapping, { kind: 'student', source: 'name' })
  assert.equal(text.mapping.oneIfAnswered, true, '不改到原本的物件')
})

// ── 範本 ─────────────────────────────────────────────────────
test('另存範本：有 CTIS 設定才存 columns（不存時間設定）', () => {
  const settings = { columns, time_settings: { meals: {} }, include_rejected: true }
  const out = toTemplateCtisColumns(settings)
  assert.equal(out.length, columns.length)
  assert.deepEqual(out[1], columns[1])
  assert.equal(toTemplateCtisColumns({ columns: [] }), undefined)
  assert.equal(toTemplateCtisColumns(null), undefined)
})

console.log(`\nCTIS 匯出第 3 批：${pass} 通過，${fail} 失敗`)
if (fail > 0) process.exitCode = 1
