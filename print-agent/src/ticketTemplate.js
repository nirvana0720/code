// 2026-07-14 改成圖片列印路線：這個檔案不再產生 { text, size, bold } 文字行陣列，
// 改成產生一份「整單內容描述」物件，交給 ticketImage.js 畫成一張圖片再列印。
// 舊的文字模式（GS !／ESC J）邏輯保留在 printer.js 裡不變，只是這次的出單流程不走那條路。

function formatDateTime(date = new Date()) {
  const pad = n => String(n).padStart(2, '0')
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

/**
 * @param {{ name?: string, eventName?: string, fields?: Array<{label: string, value: string}> }} payload
 * @returns {{ eventName: string, fields: string[], blessing1: string, blessing2: string, dateTime: string }}
 *   給 ticketImage.js 畫圖用的整單內容描述
 */
function buildDonorTicketContent(payload = {}) {
  const { name, eventName, fields: donorFields } = payload

  const fields = []
  fields.push(`姓名：${name ?? ''}`)
  for (const f of (donorFields || [])) {
    if (f?.value) fields.push(`${f.label}：${f.value}`)
  }

  return {
    // eventName 理論上不會是空的（前端一定會帶 event.name 過來），保險起見給個預設文字
    eventName: eventName || '普宜精舍',
    fields,
    blessing1: '歡迎您的蒞臨',
    blessing2: '預祝您今日法喜充滿',
    dateTime: formatDateTime(),
  }
}

module.exports = { buildDonorTicketContent }
