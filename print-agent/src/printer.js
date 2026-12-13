// ESC/POS 指令組裝 + 送到 Windows 印表機（USB 直連的 Xprinter XP-58）
//
// 技術方案：把組好的 raw bytes 寫進印表機的 Windows 分享 UNC 路徑
// （\\localhost\<印表機分享名稱>），不透過任何 native addon。
// 這是 Windows 印表機分享的內建行為：寫進分享路徑的內容會原封不動排入該印表機的
// 列印佇列（RAW 資料類型），是行之有年、常見於 POS 系統的做法（等同傳統
// copy /b file \\localhost\share 指令），跟 XP-58 這類 ESC/POS 熱感應印表機
// 常用的整合方式一致。
//
// 選這個方案，不是用 `printer` 這類 native 模組（node-thermal-printer 內部
// Windows `printer:` 介面就是包這個模組），是實測過的結果：
// - 在這台機器（沒裝 Visual Studio Build Tools）安裝 `printer` 套件，
//   npm install 過程本身就先卡在它自己的 devDependencies 版本衝突
//   （grunt-node-gyp 需要 grunt ~0.4，裝不進現代 npm），要加 --legacy-peer-deps
//   才能裝完；裝完之後編譯出來的 .node 檔案 require 時直接噴
//   「is not a valid Win32 application」，代表在沒有完整 C++ 編譯工具鏈的機器上，
//   這個套件實際上編不出可用的原生模組。
// - print-agent 最終要用 pkg 打包成單一 .exe 給良師父跑，若依賴這種 native 模組，
//   往後只要換一台建置機、Node 版本升級，都可能重演同樣的編譯失敗，風險太高。
// - 相對地，UNC 分享路徑寫入只用 Node 內建的 fs 模組，pkg 打包沒有原生模組資產
//   要處理，換機器/換 Node 版本都不用重新編譯，長期維護風險低很多。
//
// ⚠️ 前提：印表機要先在 Windows「裝置和印表機 → 印表機內容 → 共用」勾選分享
// （這一步需要系統管理員權限，是一次性設定，步驟見 SETUP.md）。
// ⚠️ 這一段目前只驗證到「Node fs 對 UNC 路徑的寫入行為符合預期」（實測過：
// 對不存在的分享名稱寫入會得到明確的網路路徑錯誤，不是語法錯誤，代表 Node 正確
// 嘗試走 Windows 的 UNC 開檔流程）。實際印表機分享 + 送出 raw bytes 是否能讓
// XP-58 正確觸發切紙、印出正確內容，因為這台建置機沒有系統管理員權限可以開分享、
// 印表機本體也不在這裡，還沒辦法端到端驗證，需要之後在有印表機的現場用
// Claude in Chrome + 實機一起測（就是這份指令原本就排定的下一步）。

const fs = require('fs')
const iconv = require('iconv-lite')

const ESC = 0x1B
const GS = 0x1D
const FS = 0x1C

const initPrinter        = () => Buffer.from([ESC, 0x40])       // ESC @：初始化印表機
const selectChineseMode  = () => Buffer.from([FS, 0x26])        // FS &：切換中文模式
const cancelChineseMode  = () => Buffer.from([FS, 0x2E])        // FS .：取消中文模式
const alignCenter        = () => Buffer.from([ESC, 0x61, 0x01])
const alignLeft          = () => Buffer.from([ESC, 0x61, 0x00])
const boldOn             = () => Buffer.from([ESC, 0x45, 0x01])
const boldOff            = () => Buffer.from([ESC, 0x45, 0x00])
const feed               = (n = 1) => Buffer.from([ESC, 0x64, n])
const cutPaper           = () => Buffer.from([GS, 0x56, 0x00])  // 全切

// GS ! n：字元大小設定。n 的 bit 分別控制寬/高倍數，這裡只用得到三種組合
const SIZE_BYTE = {
  normal: 0x00, // 原尺寸
  height: 0x01, // 只加高，不加寬
  full:   0x11, // 雙倍寬高
}
const setSize = (size) => Buffer.from([GS, 0x21, SIZE_BYTE[size] ?? SIZE_BYTE.normal])

// 行距機制：原本用 ESC 3 n（設定行距）+ ESC 2（恢復預設），良師父現場實測完全沒有效果
// （這台印表機/這個 ESC/POS clone 韌體不支援 ESC 3），改用 ESC J n（0x1B 0x4A n）：
// 印完當下這一次多走紙 n 個點，是一次性動作、不會改到後續行的預設行距，幾乎所有
// ESC/POS 相容印表機都支援，比 ESC 3 更保險。
const feedDots = (n) => Buffer.from([ESC, 0x4A, n])

function textLine(str) {
  return Buffer.concat([iconv.encode(str ?? '', 'GBK'), Buffer.from([0x0A])])
}

/**
 * 把版面資料組成 ESC/POS 指令 buffer。
 * items 陣列每個元素是：
 * - 文字行：{ type?: 'text', text, align?: 'left'|'center', bold?: boolean, size?: 'normal'|'height'|'full',
 *   big?: boolean, lineSpacing?: number }
 *   （沒有 type 視為文字行，向後相容；big:true 視為 size:'full'，向後相容舊呼叫端；
 *   lineSpacing 有給值時，這一行印完文字換行之後，會多送一次 ESC J n 額外走紙，
 *   只影響這一行後面的空隙，不會改到其他行的行距）
 * - 圖片：{ type: 'image', buffer } — buffer 是已經組好的 raw ESC/POS 指令（例如 logo.js 的 GS v 0），
 *   直接原封不動插入列印序列
 * @param {Array<object>} items
 * @returns {Buffer}
 */
function buildTicketBuffer(items) {
  const chunks = [initPrinter(), selectChineseMode()]
  for (const item of items) {
    if (item.type === 'image') {
      chunks.push(alignCenter())
      chunks.push(item.buffer)
      continue
    }
    const size = item.size ?? (item.big ? 'full' : 'normal')
    chunks.push(item.align === 'center' ? alignCenter() : alignLeft())
    if (size !== 'normal') chunks.push(setSize(size))
    if (item.bold) chunks.push(boldOn())
    chunks.push(textLine(item.text))
    if (item.lineSpacing) chunks.push(feedDots(item.lineSpacing))
    if (item.bold) chunks.push(boldOff())
    if (size !== 'normal') chunks.push(setSize('normal'))
  }
  chunks.push(cancelChineseMode())
  chunks.push(feed(3))
  chunks.push(cutPaper())
  return Buffer.concat(chunks)
}

/**
 * 2026-07-14 圖片列印路線：整張單子已經在 ticketImage.js 畫成一張圖片、轉成 GS v 0
 * 點陣圖 buffer，這裡只需要包上初始化／置中／走紙／切紙，不需要 FS &（中文模式）—
 * 因為整張單子已經是圖片，沒有任何印表機文字模式在用
 * @param {Buffer} imageBuffer 已經組好的 GS v 0 光柵點陣圖指令（例如 ticketImage.js 的輸出）
 * @returns {Buffer}
 */
function buildImageTicketBuffer(imageBuffer) {
  return Buffer.concat([initPrinter(), alignCenter(), imageBuffer, feed(3), cutPaper()])
}

/**
 * 把 buffer 送到 Windows 印表機（透過分享 UNC 路徑）
 * @param {Buffer} buffer
 * @param {{ printerName: string, timeoutMs?: number }} options printerName 對應 Windows 分享這台印表機時設定的分享名稱
 * @returns {Promise<void>} 送出失敗會 reject 明確的 Error，不吞錯誤
 */
function sendToPrinter(buffer, { printerName, timeoutMs = 5000 }) {
  return new Promise((resolve, reject) => {
    if (!printerName) {
      reject(new Error('config.json 缺少 printerName 設定'))
      return
    }
    const target = `\\\\localhost\\${printerName}`
    let settled = false
    const timer = setTimeout(() => {
      if (settled) return
      settled = true
      reject(new Error(`送出印表機逾時（${timeoutMs}ms）：${target}`))
    }, timeoutMs)

    fs.writeFile(target, buffer, (err) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (err) {
        reject(new Error(
          `送出印表機失敗：${target}（${err.code || err.message}）。` +
          '請確認印表機已在 Windows「共用」設定分享，且 config.json 的 printerName 與分享名稱一致'
        ))
        return
      }
      resolve()
    })
  })
}

module.exports = { buildTicketBuffer, buildImageTicketBuffer, sendToPrinter }
