// 從 Windows 系統字型 msjh.ttc（微軟正黑體）手動拆解出一份獨立 .ttf，讓 pureimage 能載入。
//
// 為什麼要手動拆解、不能直接讀 .ttc：
// pureimage 底層的 opentype.js 解析器只認得 sfnt version 0x00010000 或 'OTTO'，
// 遇到 .ttc 容器格式（版本標籤 'ttcf'）會直接丟「Unsupported OpenType version ttcf」，
// 這是實測確認過的相容性問題，不是猜測。
//
// 為什麼不用 fontkit 的 createSubset()：
// 試過這條路，fontkit 裝起來沒問題（純 JS，無 native 編譯），也能正確解析 msjh.ttc、
// 抓出「Microsoft JhengHei」這個字型。但 fontkit 的 subset 匯出是給 PDF 內嵌設計的，
// 只保留 glyf/loca/head/hmtx 等骨架 table，完全不含 cmap（PDF 用 glyph index 直接定址，
// 不需要字元對照表）。pureimage 的 ctx.fillText() 需要透過 cmap 把 Unicode 字元轉成
// glyph index，缺 cmap 會在渲染時噴「Cannot read properties of undefined
// (reading 'glyphIndexMap')」——這也是實測確認過的，不是猜測。
//
// 最後改成照 TrueType Collection 規格自己手動解析 .ttc header，把「微軟正黑體」這個
// 字型用到的全部 table（含 cmap／name／post…）原封不動複製出來，重新包成一個獨立、
// 完整的 sfnt 檔案——不是抽換字型，是同一份微軟正黑體字型資料，只是換成 pureimage
// 讀得懂的容器格式。實測這個做法可以正確載入並渲染中文字。
// 只在第一次用到時解析一次，之後快取在記憶體（開機／第一次列印各只做一次）。

const fs = require('fs')
const os = require('os')
const path = require('path')
const PImage = require('pureimage')

const FONT_PATH = 'C:\\Windows\\Fonts\\msjh.ttc'
const FONT_FAMILY = 'MicrosoftJhengHei'
// msjh.ttc 內含多個字型變體，實測用 fontkit 確認過裡面的順序：
// index 0 = Microsoft JhengHei（一般粗細，非 UI 版本），符合良師父要求的黑體字
const FONT_INDEX_IN_TTC = 0

// 手動解析 .ttc header，把指定 fontIndex 的完整 table 集合複製成一份獨立 sfnt buffer
function extractFontFromTTC(ttcBuffer, fontIndex) {
  const tag = ttcBuffer.toString('ascii', 0, 4)
  if (tag !== 'ttcf') throw new Error(`不是 TTC 檔案，tag=${tag}`)
  const numFonts = ttcBuffer.readUInt32BE(8)
  if (fontIndex >= numFonts) throw new Error(`fontIndex ${fontIndex} 超出範圍，numFonts=${numFonts}`)
  const sfntOffset = ttcBuffer.readUInt32BE(12 + fontIndex * 4)

  const sfntVersion = ttcBuffer.readUInt32BE(sfntOffset)
  const numTables = ttcBuffer.readUInt16BE(sfntOffset + 4)

  const entries = []
  for (let i = 0; i < numTables; i++) {
    const entryOffset = sfntOffset + 12 + i * 16
    const entryTag = ttcBuffer.slice(entryOffset, entryOffset + 4)
    const checkSum = ttcBuffer.readUInt32BE(entryOffset + 4)
    const tableOffset = ttcBuffer.readUInt32BE(entryOffset + 8)
    const tableLength = ttcBuffer.readUInt32BE(entryOffset + 12)
    entries.push({ tag: entryTag, checkSum, data: ttcBuffer.slice(tableOffset, tableOffset + tableLength) })
  }

  let entrySelector = 0
  while ((1 << (entrySelector + 1)) <= numTables) entrySelector++
  const searchRange = (1 << entrySelector) * 16
  const rangeShift = numTables * 16 - searchRange

  const headerSize = 12 + numTables * 16
  let dataOffset = headerSize
  const tableOffsets = entries.map(e => {
    const off = dataOffset
    dataOffset += Math.ceil(e.data.length / 4) * 4 // 每個 table 需 4-byte 對齊
    return off
  })

  const out = Buffer.alloc(dataOffset)
  out.writeUInt32BE(sfntVersion, 0)
  out.writeUInt16BE(numTables, 4)
  out.writeUInt16BE(searchRange, 6)
  out.writeUInt16BE(entrySelector, 8)
  out.writeUInt16BE(rangeShift, 10)

  entries.forEach((e, i) => {
    const entryOffset = 12 + i * 16
    e.tag.copy(out, entryOffset)
    out.writeUInt32BE(e.checkSum, entryOffset + 4)
    out.writeUInt32BE(tableOffsets[i], entryOffset + 8)
    out.writeUInt32BE(e.data.length, entryOffset + 12)
    e.data.copy(out, tableOffsets[i])
  })

  return out
}

let loadPromise = null

/**
 * 確保微軟正黑體已經拆解、註冊、載入進 pureimage，只做一次（之後回傳同一個快取的 Promise）。
 * @returns {Promise<string>} 字型家族名稱，畫圖時 ctx.font 直接用這個名稱
 */
function ensureFontLoaded() {
  if (loadPromise) return loadPromise
  loadPromise = (async () => {
    const ttcBuffer = fs.readFileSync(FONT_PATH)
    const extracted = extractFontFromTTC(ttcBuffer, FONT_INDEX_IN_TTC)
    // pureimage.registerFont 只吃檔案路徑，不吃 Buffer，寫到系統暫存目錄
    // （用 os.tmpdir() 而非 print-agent 內部路徑，避免 pkg 打包後對快照內路徑的疑慮）
    const tmpPath = path.join(os.tmpdir(), 'puyi-print-agent-msjh-extracted.ttf')
    fs.writeFileSync(tmpPath, extracted)
    const font = PImage.registerFont(tmpPath, FONT_FAMILY)
    await font.load()
    return FONT_FAMILY
  })()
  return loadPromise
}

module.exports = { ensureFontLoaded, FONT_FAMILY }
