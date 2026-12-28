// 職責：法會座位（山上給的名牌座位，例如「般若講堂P40-04」）的讀寫規則（純函式）。
// 存在 registrations.answers 的 mountain_seat，不是報名欄位，也不另開資料庫欄位；
// 重新匯入會覆蓋成新的座位。目前只給師父後台與匯出名單用，學員刷卡頁不顯示。
export const SEAT_KEY = 'mountain_seat'

export const getSeat = reg => String(reg?.answers?.[SEAT_KEY] ?? '').trim()

/** 這場活動有沒有人有座位（沒有的話，名單與匯出都不出現這一欄） */
export const hasAnySeat = regs => (regs || []).some(r => getSeat(r))

/** 回傳改好座位的 answers；清空時整個拿掉，不留空字串 */
export function withSeat(answers, seat) {
  const next = { ...(answers ?? {}) }
  const text = String(seat ?? '').trim()
  if (text) next[SEAT_KEY] = text
  else delete next[SEAT_KEY]
  return next
}

/** 「般若講堂P40-04」→「般若講堂⏎P40-04」，欄位窄的名單用 */
export const seatInTwoLines = seat => String(seat ?? '').replace(/^(.*[\u4e00-\u9fff])\s*([A-Za-z]?\d.*)$/, '$1\n$2')
