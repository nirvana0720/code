// 2026-07-14 圖片列印路線：把整張功德主報到單畫成一張圖片，再轉點陣圖用 GS v 0 印出，
// 不再用印表機內建的 GS !／ESC J 文字指令（那套東西反覆卡在「只有不放大/兩倍寬高兩檔可選，
// 沒有中間值」的硬體限制，這是良師父決定改用的新技術路線）。
//
// 用 pureimage 畫圖：純 JS 2D 繪圖，內部用 opentype.js 解析字型，沒有任何 native binding，
// 跟 printer.js／logo.js 選路線的考量一致（這台建置機沒有 Visual Studio Build Tools）。

const fs = require('fs')
const path = require('path')
const PImage = require('pureimage')
const { ensureFontLoaded, FONT_FAMILY } = require('./fontLoader')

const GS = 0x1D

// 印表機可印點陣寬度（XP-58 58mm 機型常見值），畫布直接畫在這個實際點陣寬度，
// 不需要另外縮放，384 已經是 8 的倍數（GS v 0 寬度需求），不用再對齊
const CANVAS_WIDTH = 384
const MARGIN_X = 16
const USABLE_WIDTH = CANVAS_WIDTH - MARGIN_X * 2

// 版面規格原本以「畫布寬度 300px」為基準抓比例換算；2026-07-14 良師父看過實印成品後
// 微調下列數值，改為直接指定最終 dot／px 數，不再套用 SCALE 公式
const SCALE = CANVAS_WIDTH / 300
const LOGO_SIZE = 192
const SUBTITLE_FONT_SIZE = 28
const FIELD_FONT_SIZE = 36
const FIELD_LINE_HEIGHT = Math.round(FIELD_FONT_SIZE * 1.7)
const BLESSING_FONT_SIZE = 28
const TIME_FONT_SIZE = Math.round(17 * SCALE)

const SUBTITLE_LINE_HEIGHT = Math.round(SUBTITLE_FONT_SIZE * 1.4)
const BLESSING_LINE_HEIGHT = Math.round(BLESSING_FONT_SIZE * 1.4)
const TIME_LINE_HEIGHT = Math.round(TIME_FONT_SIZE * 1.4)

const GAP_AFTER_LOGO = 20
const GAP_AFTER_SUBTITLE = 14
const GAP_AFTER_DIVIDER = 10
const GAP_BEFORE_DIVIDER = 10
const MARGIN_TOP = 12
const MARGIN_BOTTOM = 12
const DIVIDER_HEIGHT = 2 // 分隔線本身佔的高度（含線寬）

let logoBitmapPromise = null
function loadLogoBitmap() {
  if (!logoBitmapPromise) {
    const logoPath = path.join(__dirname, '..', 'assets', 'logo_v2_source.png')
    logoBitmapPromise = PImage.decodePNGFromStream(fs.createReadStream(logoPath))
  }
  return logoBitmapPromise
}

// 依字元逐一累加寬度做自動換行（中文沒有空白可斷詞，用字元邊界即可）
function wrapText(ctx, text, maxWidth) {
  const chars = [...text]
  const lines = []
  let current = ''
  for (const ch of chars) {
    const test = current + ch
    if (current.length > 0 && ctx.measureText(test).width > maxWidth) {
      lines.push(current)
      current = ch
    } else {
      current = test
    }
  }
  if (current) lines.push(current)
  return lines.length > 0 ? lines : ['']
}

function drawDivider(ctx, y, marginX, width) {
  const dashLen = 6, gapLen = 4
  ctx.fillStyle = '#000000'
  let x = marginX
  while (x < marginX + width) {
    const segEnd = Math.min(x + dashLen, marginX + width)
    ctx.fillRect(x, y, segEnd - x, DIVIDER_HEIGHT)
    x += dashLen + gapLen
  }
}

function centerX(ctx, text, canvasWidth) {
  return (canvasWidth - ctx.measureText(text).width) / 2
}

/**
 * 畫出整張小單，回傳 { canvas, width, height }（canvas 是 pureimage 的 Bitmap 物件）
 */
async function drawTicketCanvas(content) {
  await ensureFontLoaded()
  const logo = await loadLogoBitmap()

  // 用一個小的暫存 context 做文字量測（字型 metrics 跟畫布大小無關，只跟 ctx.font 有關）
  const measureImg = PImage.make(10, 10)
  const measureCtx = measureImg.getContext('2d')

  measureCtx.font = `${SUBTITLE_FONT_SIZE}px ${FONT_FAMILY}`
  const subtitleLines = wrapText(measureCtx, content.eventName, USABLE_WIDTH)

  // ── 第一遍：只計算總高度，不實際畫 ──
  let y = MARGIN_TOP
  y += LOGO_SIZE
  y += GAP_AFTER_LOGO
  y += subtitleLines.length * SUBTITLE_LINE_HEIGHT
  y += GAP_AFTER_SUBTITLE
  y += DIVIDER_HEIGHT
  y += GAP_AFTER_DIVIDER
  y += content.fields.length * FIELD_LINE_HEIGHT
  y += GAP_BEFORE_DIVIDER
  y += DIVIDER_HEIGHT
  y += GAP_AFTER_DIVIDER
  y += BLESSING_LINE_HEIGHT * 2
  y += TIME_LINE_HEIGHT
  y += GAP_BEFORE_DIVIDER
  y += DIVIDER_HEIGHT
  y += MARGIN_BOTTOM
  const totalHeight = Math.ceil(y)

  // ── 第二遍：實際畫在正式尺寸的畫布上 ──
  const canvas = PImage.make(CANVAS_WIDTH, totalHeight)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, CANVAS_WIDTH, totalHeight)
  ctx.fillStyle = '#000000'

  let cursorY = MARGIN_TOP
  // logo（置中，正方形，上方不加分隔線）
  ctx.drawImage(logo, 0, 0, logo.width, logo.height, (CANVAS_WIDTH - LOGO_SIZE) / 2, cursorY, LOGO_SIZE, LOGO_SIZE)
  cursorY += LOGO_SIZE + GAP_AFTER_LOGO

  // 法會/活動名稱副標（置中，可能自動換行）
  ctx.font = `${SUBTITLE_FONT_SIZE}px ${FONT_FAMILY}`
  for (const line of subtitleLines) {
    ctx.fillText(line, centerX(ctx, line, CANVAS_WIDTH), cursorY + SUBTITLE_FONT_SIZE)
    cursorY += SUBTITLE_LINE_HEIGHT
  }
  cursorY += GAP_AFTER_SUBTITLE

  // 分隔線
  drawDivider(ctx, cursorY, MARGIN_X, USABLE_WIDTH)
  cursorY += DIVIDER_HEIGHT + GAP_AFTER_DIVIDER

  // 姓名／功德項目／座位／胸花／供具（左對齊、粗體、寬鬆行距）
  // pureimage 沒有獨立的「粗體」字型檔可切換，這裡用「同一位置疊印兩次、水平偏移 1px」
  // 模擬粗體效果（跟印表機 ESC/POS 的 bold 概念不同，這是圖片描邊法，視覺上有加粗效果）
  ctx.font = `${FIELD_FONT_SIZE}px ${FONT_FAMILY}`
  for (const field of content.fields) {
    ctx.fillText(field, MARGIN_X, cursorY + FIELD_FONT_SIZE)
    ctx.fillText(field, MARGIN_X + 1, cursorY + FIELD_FONT_SIZE)
    cursorY += FIELD_LINE_HEIGHT
  }
  cursorY += GAP_BEFORE_DIVIDER

  // 分隔線
  drawDivider(ctx, cursorY, MARGIN_X, USABLE_WIDTH)
  cursorY += DIVIDER_HEIGHT + GAP_AFTER_DIVIDER

  // 祝福語 + 報到時間
  ctx.font = `${BLESSING_FONT_SIZE}px ${FONT_FAMILY}`
  ctx.fillText(content.blessing1, centerX(ctx, content.blessing1, CANVAS_WIDTH), cursorY + BLESSING_FONT_SIZE)
  cursorY += BLESSING_LINE_HEIGHT
  ctx.fillText(content.blessing2, centerX(ctx, content.blessing2, CANVAS_WIDTH), cursorY + BLESSING_FONT_SIZE)
  cursorY += BLESSING_LINE_HEIGHT

  ctx.font = `${TIME_FONT_SIZE}px ${FONT_FAMILY}`
  ctx.fillText(content.dateTime, centerX(ctx, content.dateTime, CANVAS_WIDTH), cursorY + TIME_FONT_SIZE)
  cursorY += TIME_LINE_HEIGHT
  cursorY += GAP_BEFORE_DIVIDER

  // 分隔線
  drawDivider(ctx, cursorY, MARGIN_X, USABLE_WIDTH)

  return { canvas, width: CANVAS_WIDTH, height: totalHeight }
}

// 把畫好的圖片（RGBA pixel buffer）二值化成黑白點陣，組成 GS v 0 指令。
// 這裡是文字＋線條直接畫在目標點陣解析度上（沒有縮放），不像舊 logo.js 需要處理
// 「高解析度照片縮小」的失真問題，所以用單純逐點亮度門檻值即可，不需要區塊最暗值取樣。
function binarizeToRasterCommand(canvas, threshold = 160) {
  const { width, height } = canvas
  const bytesPerRow = Math.ceil(width / 8)
  const data = Buffer.alloc(bytesPerRow * height)

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (width * y + x) * 4
      const r = canvas.data[idx], g = canvas.data[idx + 1], b = canvas.data[idx + 2]
      const brightness = 0.299 * r + 0.587 * g + 0.114 * b
      if (brightness < threshold) {
        const byteIndex = y * bytesPerRow + (x >> 3)
        data[byteIndex] |= (0x80 >> (x % 8))
      }
    }
  }

  const xL = bytesPerRow & 0xFF
  const xH = (bytesPerRow >> 8) & 0xFF
  const yL = height & 0xFF
  const yH = (height >> 8) & 0xFF
  const header = Buffer.from([GS, 0x76, 0x30, 0x00, xL, xH, yL, yH])
  return Buffer.concat([header, data])
}

/**
 * 產生整張小單的 ESC/POS 點陣圖 buffer（GS v 0 指令）
 * @param {{ eventName: string, fields: string[], blessing1: string, blessing2: string, dateTime: string }} content
 * @returns {Promise<Buffer>}
 */
async function buildTicketImageBuffer(content) {
  const { canvas } = await drawTicketCanvas(content)
  return binarizeToRasterCommand(canvas)
}

module.exports = { buildTicketImageBuffer, drawTicketCanvas, CANVAS_WIDTH }
