// 職責：檢查活動設定畫面，凡是會改 form 的元件都有拿到 setForm。
// 緣由：2026-12-09 分區塊時漏傳 setForm 給 LockControls，「自動停止異動時間」選了填不進去（2027-01-01 修正）。
// 執行：node test/run_unit.mjs（只讀程式文字，不連資料庫）
import { readFileSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { join } from 'node:path'

const dir = fileURLToPath(new URL('../src/components/', import.meta.url))
const files = ['EventInfoTab.jsx', ...readdirSync(join(dir, 'eventSettings')).filter(f => f.endsWith('.jsx')).map(f => join('eventSettings', f))]

let pass = 0
const missing = []
// 只用 form 判斷要不要顯示、自己不收 setForm 的元件（例：SessionPanels）不算漏傳
const all = files.map(f => readFileSync(join(dir, f), 'utf8')).join('\n')
const readOnly = name => new RegExp(`function ${name}\\(\\{(?![^}]*\\bsetForm\\b)[^}]*\\}`).test(all)
for (const f of files) {
  const code = readFileSync(join(dir, f), 'utf8')
  // 元件標籤：大寫開頭，到 /> 或換行後的 > 為止；這裡的元件都寫成自我結尾 />
  for (const [tag, name] of code.matchAll(/<([A-Z]\w*)\s[^<]*?\/>/g)) {
    if (!/\sform=\{form\}/.test(tag)) continue
    if (/\ssetForm=\{/.test(tag)) pass++
    else if (!readOnly(name)) missing.push(`${f} 的 <${name}>`)
  }
}

console.log('=== 活動設定：會改 form 的元件都有 setForm ===')
if (missing.length) console.log(`❌ 漏傳 setForm：${missing.join('、')}`)
if (pass < 8) console.log(`❌ 只找到 ${pass} 個元件，可能是檢查方式失效`)
if (!missing.length && pass >= 8) console.log(`✅ ${pass} 個元件都有`)
if (missing.length || pass < 8) process.exitCode = 1
