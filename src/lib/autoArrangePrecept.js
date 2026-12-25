// 職責單一：自動排車「皈戒專車」的分組與裝車（autoArrange.js 的 Step 0）。
// 專車需要兩台以上時：親友、關係連結、備註指名同車的人不拆開，同班盡量同一台。

import { getName, getClasses, findGuestHost, getGuestNote } from './carrangeHelpers'
import { getPreceptLevel } from './registrationHelpers'

const classNameOf = r => getClasses(r)[0]?.class_name ?? ''
const sum = units => units.reduce((n, u) => n + u.regIds.length, 0)
const room = car => car.seats - car.members.length

// 要坐專車的人，合併成不可拆的小單位。回傳 [{ regIds, className }]
export function buildPreceptUnits({ studentLarge, guestLarge, relGroups, studentToReg }) {
  const parent = {}
  const add  = id => { if (!(id in parent)) parent[id] = id }
  const find = id => parent[id] === id ? id : (parent[id] = find(parent[id]))
  const union = (a, b) => { parent[find(b)] = find(a) }

  // 1) 報名三皈／五戒的學員
  for (const r of studentLarge) if (getPreceptLevel(r)) add(r.registration_id)
  // 2) 關係連結：組內任一人在內 → 整組一起
  for (const rg of relGroups) {
    const ids = (rg.relationship_members ?? []).map(m => studentToReg[m.student_id]?.registration_id).filter(Boolean)
    if (!ids.some(id => id in parent)) continue
    ids.forEach(add)
    ids.forEach(id => union(ids[0], id))
  }
  // 3) 備註指名同車（只合併已在專車名單內的人；名單外的由 Step 1.5 帶進來）
  const inList = studentLarge.filter(r => r.registration_id in parent)
  for (const r of inList) {
    const note = getGuestNote(r)
    if (!note.trim()) continue
    for (const o of inList) {
      const name = getName(o)
      if (o !== r && name?.length >= 2 && note.includes(name)) union(r.registration_id, o.registration_id)
    }
  }
  // 4) 親友跟著主人
  for (const guest of guestLarge) {
    const host = findGuestHost(guest, studentLarge)
    if (!host || !(host.registration_id in parent)) continue
    add(guest.registration_id)
    union(host.registration_id, guest.registration_id)
  }

  const regById = Object.fromEntries([...studentLarge, ...guestLarge].map(r => [r.registration_id, r]))
  const byRoot = {}
  for (const id of Object.keys(parent)) (byRoot[find(id)] ||= []).push(id)
  return Object.values(byRoot).map(regIds => {
    // 單位的班別取人數最多的那一班
    const count = {}
    for (const id of regIds) if (regById[id].student_id) count[classNameOf(regById[id])] = (count[classNameOf(regById[id])] ?? 0) + 1
    const className = Object.entries(count).sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
    return { regIds, className }
  })
}

// 試著把單位裝進 count 台車。byClass=true：大班先、整班找一台；false：大單位先（較不容易剩零碎空位）
function pack(units, count, seats, byClass) {
  const cars = Array.from({ length: count }, () => ({ seats, members: [], classes: new Set() }))
  const left = []
  const put = (car, u) => { car.members.push(...u.regIds); car.classes.add(u.className) }
  const putOne = u => {
    const fits = cars.filter(c => room(c) >= u.regIds.length)
    const same = fits.filter(c => c.classes.has(u.className))
    const pool = same.length > 0 ? same : fits
    if (pool.length === 0) { left.push(u); return }
    put(pool.reduce((a, b) => room(a) >= room(b) ? a : b), u)
  }
  const bySize = (a, b) => b.regIds.length - a.regIds.length
  if (!byClass) {
    ;[...units].sort(bySize).forEach(putOne)
    return { cars, left }
  }
  const classes = {}
  for (const u of units) (classes[u.className] ||= []).push(u)
  for (const list of Object.values(classes).sort((a, b) => sum(b) - sum(a))) {
    // 整班裝得下 → 選剩餘空位最剛好的一台；裝不下 → 逐單位放，優先放已有同班的車
    const fits = cars.filter(c => room(c) >= sum(list))
    if (fits.length > 0) {
      const car = fits.reduce((a, b) => room(a) <= room(b) ? a : b)
      list.forEach(u => put(car, u))
    } else {
      ;[...list].sort(bySize).forEach(putOne)
    }
  }
  return { cars, left }
}

// 決定用幾台專車並裝車。回傳 { cars: [regIds...], left: [單位], total }
// 先用最少台數試（同班優先 → 不行再以裝得下為優先）；仍有單位裝不下且多開一台不會擠掉其他人時，才多用一台
export function arrangePreceptCars(units, { carCount, seats, otherCount }) {
  const total = sum(units)
  if (total === 0) return { cars: [], left: [], total }
  // 單位本身就比一台車大 → 只能拆成個人
  const normalized = units.flatMap(u => u.regIds.length <= seats ? [u] : u.regIds.map(id => ({ regIds: [id], className: u.className })))
  const min = Math.min(Math.max(1, Math.ceil(total / seats)), carCount)
  const attempts = [[min, true], [min, false]]
  if (min + 1 <= carCount && (carCount - min - 1) * seats >= otherCount) attempts.push([min + 1, true])
  let best = null
  for (const [count, byClass] of attempts) {
    const r = pack(normalized, count, seats, byClass)
    if (!best || sum(r.left) < sum(best.left)) best = r
    if (best.left.length === 0) break
  }
  return { cars: best.cars.map(c => c.members), left: best.left, total }
}
