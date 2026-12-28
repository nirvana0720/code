// 職責：解析山上的「戒子名牌座位貼條」PDF（純函式，輸入是 pdf.js 的文字與座標）。
// 每張貼條：左邊上下兩行「編號（A0001）／姓名」，中間「般若講堂 P40-04」，右邊上下兩行「法藏苑／B218-3」；一列三張。
// 文字順序在 PDF 裡不固定，所以用座標判斷：每個編號往右、上下各一小段範圍內的字就是同一張貼條。
const CODE_RE = /^[A-Z]\d{3,5}$/
const SAME_X = 8       // 編號與姓名左緣對齊的容許誤差（點）
const SAME_LINE = 3.5  // 同一行的上下誤差
const LABEL_WIDTH = 185
const ABOVE = 14, BELOW = 18

const join = items => items.map(i => i.text).join('').replace(/\s+/g, '')

/**
 * @param {Array<{ text, x, y }>} items 一頁的文字（y 由上往下增加）
 * @returns {{ labels: Array<{ code, name, seat, room }>, problems: string[] }} problems：看得到編號但讀不完整的貼條
 */
export function parseSeatLabels(items) {
  const clean = items.map(i => ({ ...i, text: String(i.text ?? '').trim() })).filter(i => i.text)
  const anchors = clean.filter(i => CODE_RE.test(i.text))
  const labels = [], problems = []
  for (const a of anchors) {
    const nextX = Math.min(...anchors.filter(b => b.x > a.x + 40).map(b => b.x), a.x + LABEL_WIDTH + SAME_X)
    const box = clean.filter(i => i !== a && i.x >= a.x - SAME_X && i.x < nextX - SAME_X && i.y > a.y - ABOVE && i.y < a.y + BELOW)
    const nameItem = box.find(i => Math.abs(i.x - a.x) < SAME_X && i.y > a.y && /^[\u4e00-\u9fff·．]{2,10}$/.test(i.text))
    const rest = box.filter(i => i !== nameItem).sort((p, q) => p.x - q.x)
    const line = rest[0] ? rest.filter(i => Math.abs(i.y - rest[0].y) < SAME_LINE) : []
    const m = join(line).match(/^([\u4e00-\u9fff]+[A-Z]\d{1,3}-\d{1,3})(.*)$/)
    if (!nameItem || !m) { problems.push(a.text); continue }
    const roomItems = rest.filter(i => !line.includes(i)).sort((p, q) => p.y - q.y)
    labels.push({ code: a.text, name: nameItem.text, seat: m[1], room: m[2] + join(roomItems) })
  }
  labels.sort((p, q) => p.code.localeCompare(q.code))
  return { labels, problems }
}
