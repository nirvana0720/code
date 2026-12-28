// 職責：座位貼條解析結果 ↔ 本活動報名紀錄的比對，以及要寫入的內容（純函式，畫面在 SeatImportPanel）
import { getSeat } from './seat'

const nameOf = r => r.students?.name ?? r.answers?.guest_name ?? ''
const plain = v => String(v ?? '').replace(/\s+/g, '')

/** labels：parseSeatLabels 的 labels；同一人出現兩張不同座位時視為重複，要師父自己選 */
export function buildSeatRows(labels, registrations) {
  const byName = new Map()
  for (const r of registrations) {
    const n = nameOf(r)
    if (n) byName.set(n, [...(byName.get(n) ?? []), r])
  }
  const times = new Map()
  for (const l of labels) times.set(l.name, (times.get(l.name) ?? 0) + 1)
  return labels.map((l, i) => {
    const candidates = byName.get(l.name) ?? []
    const status = candidates.length === 0 ? 'notfound' : candidates.length === 1 && times.get(l.name) === 1 ? 'matched' : 'duplicate'
    return { key: i, ...l, status, candidates, registrationId: status === 'matched' ? candidates[0].registration_id : '', included: status === 'matched' }
  })
}

export const pickedReg = row => row.candidates.find(c => c.registration_id === row.registrationId) ?? null

/** 貼條寮號跟系統不同（含系統還沒有寮號）；貼條沒寫寮號或還沒選人 → false */
export function roomDiffers(row) {
  const reg = pickedReg(row)
  return !!reg && !!row.room && plain(row.room) !== plain(reg.dormitory_room)
}

/** 有報名、但貼條上沒有的人（多半是義工，提醒師父看一下） */
export const missingRegs = (rows, registrations) => {
  const names = new Set(rows.map(r => r.name))
  return registrations.filter(r => !names.has(nameOf(r)))
}

/** 同一筆報名被選到兩次時回傳那些姓名（不可寫入） */
export function repeatedPicks(rows) {
  const seen = new Set(), names = []
  for (const r of rows.filter(x => x.included && x.registrationId)) {
    if (seen.has(r.registrationId)) names.push(r.name)
    seen.add(r.registrationId)
  }
  return [...new Set(names)]
}

export const seatPayload = (rows, updateRooms) => rows
  .filter(r => r.included && r.registrationId)
  .map(r => ({
    registration_id: r.registrationId, seat: r.seat,
    ...(updateRooms && roomDiffers(r) ? { dormitory_room: r.room } : {}),
  }))

export const oldSeat = row => { const r = pickedReg(row); return r ? getSeat(r) : '' }
