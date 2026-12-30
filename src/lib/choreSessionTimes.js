// 福慧出坡：從坡務表最上面的說明區塊讀出「出坡時間」「報到時間」（純函式，不碰資料庫與檔案）
// 認得兩種排法：
//   甲（山上實際用的）：「出坡時間」「報到時間」在同一列當欄標題，下面「上午」「下午」各一列
//   乙：標籤在最左邊，上午／下午的時間接在同一列右邊

// 「08:30:00」→「08:30」；Excel 時間序列值（0~1 小數）→「HH:MM」；其餘原樣回傳（例如「08:45~11:30」整段文字）
function cleanTimeText(raw) {
  if (!raw) return ''
  let t = String(raw).trim()
  if (/^0?\.\d+$/.test(t)) {
    const totalMinutes = Math.round(parseFloat(t) * 24 * 60)
    const hh = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0')
    const mm = String(totalMinutes % 60).padStart(2, '0')
    return `${hh}:${mm}`
  }
  t = t.replace(/(\d{1,2}:\d{2}):\d{2}\b/g, '$1')
  return t.trim()
}

const cellText = c => String(c ?? '').trim()

// 乙排法：在標籤那一列裡找出上午/下午各自的時間文字
// 優先找「上午」「下午」文字標籤後面接的時間；找不到標籤就依欄位順序（第一個給上午，第二個給下午）
function extractSessionRow(row, labelIdx) {
  const rest = row.slice(labelIdx + 1).map(cellText).filter(Boolean)
  if (rest.length === 0) return { am: '', pm: '' }
  const joined = rest.join(' ')
  const amMatch = joined.match(/上午[:：]?\s*([\d:：~\-－\s]+)/)
  const pmMatch = joined.match(/下午[:：]?\s*([\d:：~\-－\s]+)/)
  if (amMatch || pmMatch) {
    return {
      am: amMatch ? cleanTimeText(amMatch[1]) : '',
      pm: pmMatch ? cleanTimeText(pmMatch[1]) : '',
    }
  }
  return { am: cleanTimeText(rest[0] ?? ''), pm: cleanTimeText(rest[1] ?? '') }
}

// 在說明區塊（標題列之前的所有列）找出含有指定標籤文字的列
function findLabelRow(rows, limit, label) {
  for (let i = 0; i < limit; i++) {
    const row = rows[i] ?? []
    const idx = row.findIndex(c => cellText(c).includes(label))
    if (idx !== -1) return { row, idx, rowIdx: i }
  }
  return null
}

// 甲排法：從標題列往下找「上午」「下午」開頭的列，依欄位範圍取出坡／報到時間
// 儲存格有合併，時間不一定剛好在標題正下方，所以取「這個標題到下一個標題之間」第一個像時間的格子
function extractTable(rows, limit, workLabel, checkinLabel) {
  const times = { am_work: '', am_checkin: '', pm_work: '', pm_checkin: '' }
  const pick = (row, from, to) => {
    const cell = row.slice(from, to).map(cellText).find(c => /\d/.test(c))
    return cleanTimeText((cell ?? '').replace(/^[上下]午[:：]?\s*/, ''))
  }
  const endOf = (self, other) => (other.idx > self.idx ? other.idx : undefined)
  for (let i = workLabel.rowIdx + 1; i < limit; i++) {
    const row = rows[i] ?? []
    const first = row.map(cellText).find(Boolean) ?? ''
    const key = first.startsWith('上午') ? 'am' : first.startsWith('下午') ? 'pm' : null
    if (!key || times[`${key}_work`] || times[`${key}_checkin`]) continue
    times[`${key}_work`] = pick(row, workLabel.idx, endOf(workLabel, checkinLabel))
    times[`${key}_checkin`] = pick(row, checkinLabel.idx, endOf(checkinLabel, workLabel))
  }
  return times
}

/**
 * 解析 Excel 最上面說明區塊的「出坡時間」「報到時間」，抓不到就回傳空字串（不擋住整份匯入）
 * @param {string[][]} rows  整張工作表的文字
 * @param {number} headerIdx  坡務標題列的位置（只看這一列之前的內容）
 * @returns {{am_work: string, am_checkin: string, pm_work: string, pm_checkin: string}}
 */
export function parseSessionTimes(rows, headerIdx) {
  try {
    const workRow = findLabelRow(rows, headerIdx, '出坡時間')
    const checkinRow = findLabelRow(rows, headerIdx, '報到時間')
    if (workRow && checkinRow && workRow.rowIdx === checkinRow.rowIdx && workRow.idx !== checkinRow.idx) {
      return extractTable(rows, headerIdx, workRow, checkinRow)
    }
    const work = workRow ? extractSessionRow(workRow.row, workRow.idx) : { am: '', pm: '' }
    const checkin = checkinRow ? extractSessionRow(checkinRow.row, checkinRow.idx) : { am: '', pm: '' }
    return { am_work: work.am, am_checkin: checkin.am, pm_work: work.pm, pm_checkin: checkin.pm }
  } catch {
    return { am_work: '', am_checkin: '', pm_work: '', pm_checkin: '' }
  }
}
