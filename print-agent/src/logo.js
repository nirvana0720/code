// 把精舍 logo（assets/logo_source.png，正式版塔＋蓮花圖案）轉成 ESC/POS 點陣圖指令，
// 只轉換一次、快取在記憶體，之後每次列印直接複用。
//
// 用 pngjs 解 PNG：純 JS PNG decoder，不需要任何 C++ 編譯（跟 printer.js 選 UNC 路徑
// 送印、不用 native `printer` 模組是同一個考量——這台建置機沒有 Visual Studio Build
// Tools，任何需要 node-gyp 編譯的套件都裝不起來，詳見 printer.js 檔頭註解）。

const fs = require('fs')
const path = require('path')
const { PNG } = require('pngjs')

const GS = 0x1D

// 58mm 紙印表機可印寬度約 384 dot；logo 目標寬度抓 288 dot（8 的倍數，GS v 0 的寬度
// 是以「每列 byte 數」表示，必須整除 8），比上一輪的 224 更大更清楚，離 384 上限還有餘裕。
// 寬度加大代表縮圖壓縮比例變小（原圖 2717 寬），保留的線條細節更多
const TARGET_WIDTH_DOTS = 288

// 二值化門檻值：原始 logo_source.png 是 2717x2126 縮到 224 dot 寬，縮圖比例約 1:12，
// 線條偏細，邊緣常有反鋸齒的灰階過渡色。128（純中間值）容易把這些邊緣灰階像素判成白色、
// 讓細線斷裂看不出輪廓，所以放寬到 160，讓線條邊緣的灰階也算進黑點，看起來比較連續。
const BINARIZE_THRESHOLD = 160

// 跟 config.json 同一套路徑邏輯：打包成 .exe 後 __dirname 指向 pkg 快照內部，
// logo 圖檔要跟著 exe 放外面（assets/ 資料夾）才能被讀到，不烘進快照
const baseDir = process.pkg ? path.dirname(process.execPath) : path.join(__dirname, '..')
const logoPath = path.join(baseDir, 'assets', 'logo_source.png')

let cachedBuffer = null

function loadPng(filePath) {
  return new Promise((resolve, reject) => {
    fs.createReadStream(filePath)
      .pipe(new PNG())
      .on('parsed', function parsed() { resolve(this) })
      .on('error', reject)
  })
}

function brightnessAt(png, srcX, srcY) {
  const idx = (srcY * png.width + srcX) * 4
  const r = png.data[idx]
  const g = png.data[idx + 1]
  const b = png.data[idx + 2]
  const a = png.data[idx + 3]
  const alpha = a / 255
  // 透明區塊鋪白色背景再算亮度，避免被誤判成黑點（這張 logo 本身不透明，但保留這段
  // 讓函式對有 alpha 的圖也安全）
  const rr = r * alpha + 255 * (1 - alpha)
  const gg = g * alpha + 255 * (1 - alpha)
  const bb = b * alpha + 255 * (1 - alpha)
  return 0.299 * rr + 0.587 * gg + 0.114 * bb
}

// 區塊最暗值縮放 + 二值化：原圖縮圖比例大（約 1:12），單點最近鄰取樣很容易完全跳過細線
// （取樣點剛好落在細線兩側的空白處），改成「每個目標點對應的來源區塊裡取最暗的一點」，
// 只要細線經過這個區塊裡的任何一個像素就會被抓到，比單純調門檻值更能保留細線輪廓。
// 高度依比例縮放，不強制對齊 8 的倍數（GS v 0 只有寬度需要 byte 對齊）。
function resizeAndBinarize(png, targetWidth, threshold) {
  const srcW = png.width
  const srcH = png.height
  const scale = targetWidth / srcW
  const targetHeight = Math.max(1, Math.round(srcH * scale))
  const paddedWidth = Math.ceil(targetWidth / 8) * 8

  const bits = new Uint8Array(paddedWidth * targetHeight) // 1 = 黑點，0 = 白點
  for (let y = 0; y < targetHeight; y++) {
    const srcYStart = Math.floor(y / scale)
    const srcYEnd = Math.max(srcYStart + 1, Math.min(srcH, Math.floor((y + 1) / scale)))
    for (let x = 0; x < targetWidth; x++) {
      const srcXStart = Math.floor(x / scale)
      const srcXEnd = Math.max(srcXStart + 1, Math.min(srcW, Math.floor((x + 1) / scale)))

      let minBrightness = 255
      for (let sy = srcYStart; sy < srcYEnd; sy++) {
        for (let sx = srcXStart; sx < srcXEnd; sx++) {
          const brightness = brightnessAt(png, sx, sy)
          if (brightness < minBrightness) minBrightness = brightness
        }
      }
      bits[y * paddedWidth + x] = minBrightness < threshold ? 1 : 0
    }
  }
  return { width: paddedWidth, height: targetHeight, bits }
}

// 把二值化點陣資料組成 GS v 0 光柵點陣圖指令：GS v 0 m xL xH yL yH d1...dk
// m=0（正常尺寸）；xL/xH 是每列 byte 數（width/8）；yL/yH 是總列數（height，dot 為單位）
function buildRasterCommand({ width, height, bits }) {
  const bytesPerRow = width / 8
  const xL = bytesPerRow & 0xFF
  const xH = (bytesPerRow >> 8) & 0xFF
  const yL = height & 0xFF
  const yH = (height >> 8) & 0xFF

  const data = Buffer.alloc(bytesPerRow * height)
  for (let y = 0; y < height; y++) {
    for (let byteX = 0; byteX < bytesPerRow; byteX++) {
      let byte = 0
      for (let bit = 0; bit < 8; bit++) {
        const x = byteX * 8 + bit
        if (bits[y * width + x]) byte |= (0x80 >> bit)
      }
      data[y * bytesPerRow + byteX] = byte
    }
  }

  const header = Buffer.from([GS, 0x76, 0x30, 0x00, xL, xH, yL, yH])
  return Buffer.concat([header, data])
}

/**
 * 取得 logo 的 ESC/POS 點陣圖 buffer（GS v 0 指令）。只在第一次呼叫時實際轉換，
 * 之後從記憶體快取直接回傳，不會每次列印都重新讀圖/轉換。
 * @returns {Promise<Buffer|null>} 讀不到圖檔時回傳 null，呼叫端應視為「沒有 logo」，不擋列印
 */
async function getLogoBuffer() {
  if (cachedBuffer) return cachedBuffer
  if (!fs.existsSync(logoPath)) {
    console.warn(`[logo] 找不到 logo 圖檔：${logoPath}`)
    return null
  }
  try {
    const png = await loadPng(logoPath)
    const bitmap = resizeAndBinarize(png, TARGET_WIDTH_DOTS, BINARIZE_THRESHOLD)
    cachedBuffer = buildRasterCommand(bitmap)
    return cachedBuffer
  } catch (err) {
    console.warn(`[logo] logo 圖檔轉換失敗：${err.message}`)
    return null
  }
}

module.exports = { getLogoBuffer }
