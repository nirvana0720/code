// 職責：領隊報到頁「寮區」頁籤的分組排序邏輯（純函式，唯讀顯示，不含報到互動）
import { getMemberName } from './checkinHelpers'

const byNameZhTW = (a, b) => getMemberName(a).localeCompare(getMemberName(b), 'zh-TW', { numeric: true })

/**
 * 把山上的寮號拆成「寮房」與「床位」，例如「中智寮514-1」→ 寮房「中智寮514」、床位「514-1」。
 * 只有「兩位數以上的房號＋連字號＋1～2 位數字」結尾才算有床位；其他寫法整串當寮房、床位為空字串。
 */
export function splitDormitoryRoom(value) {
  const text = String(value ?? '').trim()
  const m = text.match(/^(.*\d{2,}[A-Za-z]?)\s*[-－–]\s*(\d{1,2})$/)
  if (!m) return { room: text, bed: '' }
  const roomNo = m[1].match(/[A-Za-z]?\d+[A-Za-z]?$/)[0]
  return { room: m[1], bed: `${roomNo}-${m[2]}` }
}

/**
 * 依 registrations.dormitory_room 分組：同寮房（不含床位）排在一起，組標題「寮房（人數）」，
 * 組內依床位、再依姓名排序；沒有寮房資料的人獨立歸一組「未分配」放最後。
 * 回傳：[{ key, label, members }]，依房號排序（未分配固定最後）
 */
export function groupMembersByDormitory(members) {
  const bedOf = m => splitDormitoryRoom(m.registrations?.dormitory_room).bed
  const byBedThenName = (a, b) =>
    bedOf(a).localeCompare(bedOf(b), 'zh-TW', { numeric: true }) || byNameZhTW(a, b)
  const byRoom = new Map()
  const unassigned = []

  for (const m of members) {
    const { room } = splitDormitoryRoom(m.registrations?.dormitory_room)
    if (!room) { unassigned.push(m); continue }
    if (!byRoom.has(room)) byRoom.set(room, [])
    byRoom.get(room).push(m)
  }

  const result = [...byRoom.entries()]
    .sort(([a], [b]) => a.localeCompare(b, 'zh-TW', { numeric: true }))
    .map(([room, list]) => ({
      key: room,
      label: `${room}（${list.length}人）`,
      members: [...list].sort(byBedThenName),
    }))

  if (unassigned.length > 0) {
    result.push({
      key: '__unassigned__',
      label: `未分配（${unassigned.length}人）`,
      members: [...unassigned].sort(byNameZhTW),
    })
  }

  return result
}
