// 職責單一：排車頁「匯出分車名單」Excel 產生邏輯（從 CarrangementDetailPage.jsx 搬出）
// 支援多日回山排車：dateKeysAll 有多個日期時，每個日期各自的大車/小車/其他交通 sheet
// 名稱加上日期前綴；單日活動 dateKeysAll = [null]，行為與搬出前完全相同。
import { printSheet, groupedPrintSheet } from './styledXlsx/table'
import { downloadXlsx } from './styledXlsx/writer'
import { formatPhone, formatDateRange, nameInTwoLines, safeFileName } from './styledXlsx/format'
import { getName, getClasses, getGuestNote, fieldKeysFor, isLargeCar, isSmallCar, computeSmallGroups, keyFor } from './carrangeHelpers'
import { getPreceptFlags, volunteerGroupText } from './registrationHelpers'
import { formatDateWithWeekday, isInSlot } from './attendDateHelpers'
import { regTiming, carTiming } from './tripTiming'
import { withoutRideNote } from './carNoteText'
import { getSeat, hasAnySeat, seatInTwoLines } from './seat'

// 各欄寬度（A4 橫式、14 級）。班級、組別列印時不需要，欄位保留但隱藏，要看時在 Excel 取消隱藏即可。
const COLUMN = {
  序號: { width: 7 }, 車次: { width: 11 }, 車號: { width: 16 }, 說明: { width: 16, left: true },
  姓名: { width: 24, left: true }, 班級: { width: 17, left: true, hidden: true }, 組別: { width: 11, hidden: true },
  身份別: { width: 11 }, 電話: { width: 19 }, 去程: { width: 7 }, 回程: { width: 7 },
  去程方式: { width: 24 }, 回程方式: { width: 24 }, 寮號: { width: 21 }, 座位: { width: 22 }, 備註: { width: 35, left: true },
  上午坡務位置: { width: 20, left: true }, 下午坡務位置: { width: 20, left: true },
}
// 依車分區的分頁：車次要放大字和人數，備註讓一點寬度給它
const GROUPED = { 車次: { width: 15 }, 座位: { width: 13 }, 備註: { width: 28 } }
// 有座位欄時備註縮短，整張 A4 橫式的字才不會縮得太小
const WITH_SEAT = { 備註: { width: 20 } }
const toColumns = (headers, grouped) => {
  const extra = { ...(grouped && GROUPED), ...(headers.includes('座位') && WITH_SEAT) }
  return headers.map(header => ({ header, width: 14, ...COLUMN[header], ...extra[header] }))
}

const classRank = name => {
  if (!name) return [9, 9]
  const day = name.includes('日間') ? 0 : name.includes('夜間') ? 1 : 2
  let lv = 5
  if (name.includes('初級')) lv = 1
  else if (name.includes('中級')) lv = 2
  else if (name.includes('高級')) lv = 3
  else if (name.includes('研經')) lv = 4
  return [day, lv]
}
const sortByClassGroup = (a, b) => {
  const ca = getClasses(a)[0] || {}
  const cb = getClasses(b)[0] || {}
  const [dA, lA] = classRank(ca.class_name)
  const [dB, lB] = classRank(cb.class_name)
  if (dA !== dB) return dA - dB
  if (lA !== lB) return lA - lB
  return (ca.group_name ?? '').localeCompare(cb.group_name ?? '', 'zh-TW')
}

function clusterByMentions(arr) {
  if (arr.length < 2) return arr
  const parent = arr.map((_, i) => i)
  const find = i => parent[i] === i ? i : (parent[i] = find(parent[i]))
  const union = (i, j) => { const ri = find(i), rj = find(j); if (ri !== rj) parent[ri] = rj }
  for (let i = 0; i < arr.length; i++) {
    const note = getGuestNote(arr[i])
    if (!note.trim()) continue
    for (let j = 0; j < arr.length; j++) {
      if (i === j) continue
      const nm = getName(arr[j])
      if (nm && nm.length >= 2 && note.includes(nm)) union(i, j)
    }
  }
  const seen = new Array(arr.length).fill(false)
  const result = []
  for (let i = 0; i < arr.length; i++) {
    if (seen[i]) continue
    const root = find(i)
    for (let j = i; j < arr.length; j++) {
      if (!seen[j] && find(j) === root) { result.push(arr[j]); seen[j] = true }
    }
  }
  return result
}

// 備註欄用 / 串接，日期也有 /，加括號才分得清楚
const bracket = label => label ? `【${label}】` : ''

const preceptText = r => {
  const { refuge, five } = getPreceptFlags(r)
  if (refuge && five) return '三皈、五戒'
  if (five) return '五戒'
  if (refuge) return '三皈'
  return ''
}

const guestsOfHost = (host, pool) => {
  if (!host?.student_id) return []
  const hostName = getName(host)
  return pool.filter(g => {
    if (g.host_student_id && g.host_student_id === host.student_id) return true
    const note = getGuestNote(g)
    if (note && hostName.length >= 2 && note.includes(hostName)) return true
    return false
  })
}

/** 組出全部工作表；沒有車輛時回空陣列 */
export function buildCarrangementSheets({ event, regs, regMap, allMonks, choreLocations, dateKeysAll, carsByDir, orphanByDir, smallOverridesByDir, otherDateCarsByDir = {}, smallPreDepartByDir = {}, smallLateReturnByDir = {}, headLeaderRegId = '' }) {
  const clsOf = r => getClasses(r).map(c => c.class_name).filter(Boolean).join('\n')
  const grpOf = r => getClasses(r).map(c => c.group_name).filter(Boolean).join('\n')
  const idOf  = r => r.answers?.identity ?? (r.student_id ? '' : '訪客')

  const phoneOf = r => formatPhone(r.student_id ? r.students?.phone : r.answers?.guest_phone)
  const eventName = event?.name ?? '活動'
  const eventDate = formatDateRange(event?.date_start, event?.date_end)
  // group：不同車之間要分區時給的合併設定（見 groupedPrintSheet）
  const makeSheet = (label, dateText, headers, data, extra = '', group = null) => (group ? groupedPrintSheet : printSheet)({
    ...group,
    name: label, title: `${eventName}　分車名單`,
    subtitle: [label, dateText && `日期：${dateText}`, extra].filter(Boolean).join('　　'),
    columns: toColumns(headers, !!group), data,
  })

  const regNames = new Set(regs.map(r => r.students?.name ?? r.answers?.guest_name).filter(Boolean))
  const isHeadLeader = r => !!headLeaderRegId && r.registration_id === headLeaderRegId

  // 座位：這場活動有人匯入座位才出現，放在寮號右邊
  const seatHeaders = hasAnySeat(regs) ? ['座位'] : []
  const seatCols = (r, twoLines = false) =>
    seatHeaders.map(() => (r ? (twoLines ? seatInTwoLines(getSeat(r)) : getSeat(r)) : ''))

  const showChoreCols = !!event?.is_chore_event
  const choreColHeaders = showChoreCols ? ['上午坡務位置', '下午坡務位置'] : []
  const fmtChore = s => s ? `${s.unit || s.work_content || ''}${s.location ? `（${s.location}）` : ''}` : ''
  const choreColsFor = regId => showChoreCols
    ? [fmtChore(choreLocations[regId]?.['上午']), fmtChore(choreLocations[regId]?.['下午'])]
    : []

  function buildLargeCarSheet(label, dateText, carName, upCar, downCar) {
    const upMembers   = new Set(upCar?.members ?? [])
    const downMembers = new Set(downCar?.members ?? [])
    const upLeaders   = new Set(upCar?.leaders ?? [])
    const downLeaders = new Set(downCar?.leaders ?? [])
    const upMonkIds   = new Set(upCar?.monks ?? [])
    const downMonkIds = new Set(downCar?.monks ?? [])
    const viceAny     = new Set([...(upCar?.viceLeaders ?? []), ...(downCar?.viceLeaders ?? [])])

    const allIds  = [...new Set([...upMembers, ...downMembers])]
    const allRegs = allIds.map(id => regMap[id]).filter(Boolean)

    // 順序：法師（下面先列）→ 總領隊 → 領隊 → 副領隊 → 他們的親友 → 其他學員（各自帶親友）
    const roleOf = r => {
      const id = r.registration_id
      if (isHeadLeader(r)) return '總領隊'
      if (upLeaders.has(id) || downLeaders.has(id)) return '領隊'
      return viceAny.has(id) ? '副領隊' : ''
    }
    const staff = ['總領隊', '領隊', '副領隊']
      .flatMap(role => allRegs.filter(r => roleOf(r) === role).sort(sortByClassGroup))
    const otherStudents = allRegs.filter(r => r.student_id && !roleOf(r))
    const guestPool     = allRegs.filter(r => !r.student_id && !roleOf(r))

    const sortedStudents = clusterByMentions([...otherStudents].sort(sortByClassGroup))

    const finalRegs = [...staff]
    let remaining = [...guestPool]
    const flush = host => {
      const attached = guestsOfHost(host, remaining)
      finalRegs.push(...attached)
      remaining = remaining.filter(g => !attached.includes(g))
    }
    staff.forEach(flush)
    for (const r of sortedStudents) { finalRegs.push(r); flush(r) }
    finalRegs.push(...remaining)

    const headers = ['序號', '車次', '姓名', '班級', '組別', '身份別', '電話', '去程', '回程', '寮號', ...seatHeaders, '備註', ...choreColHeaders]
    const data = []
    let seq = 1

    const allMonkIds = [...new Set([...upMonkIds, ...downMonkIds])]
    for (const mid of allMonkIds) {
      const monk = allMonks.find(m => m.id === mid)
      if (!monk) continue
      const up   = upMonkIds.has(mid)   ? 'V' : ''
      const down = downMonkIds.has(mid) ? 'V' : ''
      data.push([seq++, carName, monk.name, '', '', '法師', '', up, down, '', ...seatCols(null), '法師', ...choreColsFor(null)])
    }

    for (const r of finalRegs) {
      const up   = upMembers.has(r.registration_id)   ? 'V' : ''
      const down = downMembers.has(r.registration_id) ? 'V' : ''
      const origNote = withoutRideNote(getGuestNote(r), regNames)
      const pTxt = preceptText(r)
      const parts = []
      if (pTxt) parts.push(pTxt)
      if (roleOf(r)) parts.push(roleOf(r))
      if (up)   parts.push(bracket(regTiming(r, 'up', event)?.label))
      if (down) parts.push(bracket(regTiming(r, 'down', event)?.label))
      if (idOf(r) === '義工') parts.push(volunteerGroupText(r.answers))
      if (origNote) parts.push(origNote)
      const phone = phoneOf(r)
      data.push([seq++, carName, nameInTwoLines(getName(r)), clsOf(r), grpOf(r), idOf(r), phone, up, down, r.dormitory_room ?? '', ...seatCols(r), parts.filter(Boolean).join('/'), ...choreColsFor(r.registration_id)])
    }

    const count = i => data.filter(d => d[i] === 'V').length
    return makeSheet(label, dateText, headers, data, `去程 ${count(7)} 人　回程 ${count(8)} 人`)
  }

  function buildSmallCarSheet(label, dateText, dateKey) {
    const upKey = keyFor(dateKey, 'up'), downKey = keyFor(dateKey, 'down')
    const upSmallRegs   = regs.filter(r => isSmallCar(r.answers, 'up')   && isInSlot(r.answers, dateKey, 'up'))
    const downSmallRegs = regs.filter(r => isSmallCar(r.answers, 'down') && isInSlot(r.answers, dateKey, 'down'))
    const upRes   = computeSmallGroups(upSmallRegs,   'up')
    const downRes = computeSmallGroups(downSmallRegs, 'down')

    const byDriver = new Map()
    const touch = (key, plate) => {
      if (!byDriver.has(key)) byDriver.set(key, { plate: '', up: null, down: null })
      if (plate && !byDriver.get(key).plate) byDriver.get(key).plate = plate
    }
    for (const g of upRes.matchedGroups)   { touch(g.key, g.plate); byDriver.get(g.key).up   = g }
    for (const g of downRes.matchedGroups) { touch(g.key, g.plate); byDriver.get(g.key).down = g }

    const upOM   = orphanByDir[upKey] ?? {}
    const downOM = orphanByDir[downKey] ?? {}
    const upGM   = smallOverridesByDir[upKey] ?? {}
    const downGM = smallOverridesByDir[downKey] ?? {}

    const headers = ['序號', '車次', '車號', '姓名', '班級', '組別', '身份別', '電話', '去程', '回程', '寮號', ...seatHeaders, '備註', ...choreColHeaders]
    const data = []
    let seq = 1
    let carIdx = 1

    for (const [driverKey, { plate, up, down }] of byDriver) {
      const carName = `小車${carIdx++}`
      const upMemberIds = new Set()
      const downMemberIds = new Set()
      if (up)   up.members.forEach(r   => upMemberIds.add(r.registration_id))
      if (down) down.members.forEach(r => downMemberIds.add(r.registration_id))
      upRes.orphans.filter(o => upOM[o.registration_id] === driverKey).forEach(o => upMemberIds.add(o.registration_id))
      downRes.orphans.filter(o => downOM[o.registration_id] === driverKey).forEach(o => downMemberIds.add(o.registration_id))
      regs.filter(r => upGM[r.registration_id] === driverKey).forEach(r => upMemberIds.add(r.registration_id))
      regs.filter(r => downGM[r.registration_id] === driverKey).forEach(r => downMemberIds.add(r.registration_id))

      const allIds  = [...new Set([...upMemberIds, ...downMemberIds])]
      const allRegs = allIds.map(id => regMap[id]).filter(Boolean)

      const driverReg  = allRegs.find(r => r.registration_id === driverKey)
      const others     = allRegs.filter(r => r.registration_id !== driverKey)
      const sortedOthers = [...others].sort(sortByClassGroup)

      // 小車整車一起算提前／延後；日期疑似填錯的人另外標「請確認」
      const regsOf = ids => [...ids].map(id => regMap[id]).filter(Boolean)
      const upTiming   = carTiming(regsOf(upMemberIds),   'up',   event, !!smallPreDepartByDir[upKey]?.[driverKey])
      const downTiming = carTiming(regsOf(downMemberIds), 'down', event, !!smallLateReturnByDir[downKey]?.[driverKey])
      const timingNote = (r, dir, car) => {
        const own = regTiming(r, dir, event)
        return own?.suspicious ? own.label : (own?.date ? own.label : car?.label)
      }

      const ordered = []
      if (driverReg) ordered.push(driverReg)
      ordered.push(...sortedOthers)

      for (const r of ordered) {
        const isDriver = r.registration_id === driverKey
        const up_   = upMemberIds.has(r.registration_id)   ? 'V' : ''
        const down_ = downMemberIds.has(r.registration_id) ? 'V' : ''
        const origNote = withoutRideNote(getGuestNote(r), regNames)
        const pTxt = preceptText(r)
        const parts = []
        if (pTxt) parts.push(pTxt)
        if (isHeadLeader(r)) parts.push('總領隊')
        if (isDriver) parts.push('司機')
        if (up_)   parts.push(bracket(timingNote(r, 'up', upTiming)))
        if (down_) parts.push(bracket(timingNote(r, 'down', downTiming)))
        if (idOf(r) === '義工') parts.push(volunteerGroupText(r.answers))
        if (origNote) parts.push(origNote)
        const phone = phoneOf(r)
        data.push([seq++, carName, plate || '', nameInTwoLines(getName(r)), clsOf(r), grpOf(r), idOf(r), phone, up_, down_, r.dormitory_room ?? '', ...seatCols(r, true), parts.filter(Boolean).join('/'), ...choreColsFor(r.registration_id)])
      }
    }

    const upUnassigned   = upRes.orphans.filter(o => !upOM[o.registration_id])
    const downUnassigned = downRes.orphans.filter(o => !downOM[o.registration_id])
    const unassignedIds  = [...new Set([
      ...upUnassigned.map(o => o.registration_id),
      ...downUnassigned.map(o => o.registration_id),
    ])]
    for (const id of unassignedIds) {
      const r = regMap[id]
      if (!r) continue
      const upV   = upUnassigned.some(o => o.registration_id === id)   ? 'V' : ''
      const downV = downUnassigned.some(o => o.registration_id === id) ? 'V' : ''
      const origNote   = getGuestNote(r) // 還沒排進車的人，想跟誰同車仍要看得到
      const pTxt = preceptText(r)
      const carpoolUp   = r.answers?.[fieldKeysFor('up').carpool]   ?? ''
      const carpoolDown = r.answers?.[fieldKeysFor('down').carpool] ?? ''
      const carpool = carpoolUp || carpoolDown
      const parts = []
      if (pTxt) parts.push(pTxt)
      if (isHeadLeader(r)) parts.push('總領隊')
      if (carpool) parts.push(`→ ${carpool}`)
      if (upV)   parts.push(bracket(regTiming(r, 'up', event)?.label))
      if (downV) parts.push(bracket(regTiming(r, 'down', event)?.label))
      if (idOf(r) === '義工') parts.push(volunteerGroupText(r.answers))
      if (origNote) parts.push(origNote)
      const phone = phoneOf(r)
      data.push([seq++, '小車（未指定）', '', nameInTwoLines(getName(r)), clsOf(r), grpOf(r), idOf(r), phone, upV, downV, r.dormitory_room ?? '', ...seatCols(r, true), parts.filter(Boolean).join('/'), ...choreColsFor(r.registration_id)])
    }

    // 車次、車號合併放大，方便現場找車
    return data.length > 0 ? makeSheet(label, dateText, headers, data, '', { groupCols: [1, 2] }) : null
  }

  function buildOtherTransportSheet() {
    const transportUpKey   = fieldKeysFor('up').transport
    const transportDownKey = fieldKeysFor('down').transport
    const otherRegs = regs.filter(r => {
      const upOther   = !isLargeCar(r, 'up')   && !isSmallCar(r.answers, 'up')
      const downOther = !isLargeCar(r, 'down') && !isSmallCar(r.answers, 'down')
      return upOther || downOther
    })
    if (otherRegs.length === 0) return null

    const sortedRegs = [...otherRegs].sort(sortByClassGroup)
    const headers = ['序號', '姓名', '班級', '組別', '身份別', '電話', '去程方式', '回程方式', '寮號', ...seatHeaders, '備註', ...choreColHeaders]
    const data = []
    let seq = 1
    for (const r of sortedRegs) {
      const origNote = withoutRideNote(getGuestNote(r), regNames)
      const pTxt = preceptText(r)
      const parts = []
      if (pTxt) parts.push(pTxt)
      if (isHeadLeader(r)) parts.push('總領隊')
      if (idOf(r) === '義工') parts.push(volunteerGroupText(r.answers))
      if (origNote) parts.push(origNote)
      const phone = phoneOf(r)
      const upT   = r.answers?.[transportUpKey]   ?? ''
      const downT = r.answers?.[transportDownKey] ?? ''
      data.push([seq++, nameInTwoLines(getName(r)), clsOf(r), grpOf(r), idOf(r), phone, upT, downT, r.dormitory_room ?? '', ...seatCols(r), parts.filter(Boolean).join('/'), ...choreColsFor(r.registration_id)])
    }
    return makeSheet('其他交通', eventDate, headers, data)
  }

  // 「其他日期」分頁：提前掛單回山／延後回家的少數人，另外用獨立分組區塊呈現，不跟正常日期資料混在一起
  function buildOtherDateSheet(direction, cars) {
    if (!cars || cars.length === 0) return null
    const headers = ['序號', '車次', '說明', '姓名', '班級', '組別', '身份別', '電話', '寮號', ...seatHeaders, '備註', ...choreColHeaders]
    const data = []
    let seq = 1
    for (const car of cars) {
      for (const regId of car.members) {
        const r = regMap[regId]
        if (!r) continue
        const origNote = withoutRideNote(getGuestNote(r), regNames)
        const pTxt = preceptText(r)
        const parts = []
        if (pTxt) parts.push(pTxt)
        if (isHeadLeader(r)) parts.push('總領隊')
        if (idOf(r) === '義工') parts.push(volunteerGroupText(r.answers))
        if (origNote) parts.push(origNote)
        const phone = phoneOf(r)
        data.push([seq++, car.car_name, car.note ?? '', nameInTwoLines(getName(r)), clsOf(r), grpOf(r), idOf(r), phone, r.dormitory_room ?? '', ...seatCols(r, true), parts.filter(Boolean).join('/'), ...choreColsFor(r.registration_id)])
      }
    }
    return data.length > 0 ? makeSheet(`其他日期・${direction === 'up' ? '去程' : '回程'}`, '', headers, data, '', { groupCols: [1, 2], bigCols: [1] }) : null
  }

  const sheets = []

  for (const dateKey of dateKeysAll) {
    const upKey = keyFor(dateKey, 'up'), downKey = keyFor(dateKey, 'down')
    const upCars   = carsByDir[upKey]   ?? []
    const downCars = carsByDir[downKey] ?? []
    const datePrefix = dateKey ? `${formatDateWithWeekday(dateKey)} ` : ''
    const dateText = dateKey ? formatDateRange(dateKey) : eventDate

    const orderedNames = []
    const seenNames = new Set()
    for (const c of upCars)   if (!seenNames.has(c.car_name)) { orderedNames.push(c.car_name); seenNames.add(c.car_name) }
    for (const c of downCars) if (!seenNames.has(c.car_name)) { orderedNames.push(c.car_name); seenNames.add(c.car_name) }

    for (const carName of orderedNames) {
      const upCar   = upCars.find(c   => c.car_name === carName)
      const downCar = downCars.find(c => c.car_name === carName)
      sheets.push(buildLargeCarSheet(`${datePrefix}${carName}`, dateText, carName, upCar, downCar))
    }

    sheets.push(buildSmallCarSheet(`${datePrefix}小車`, dateText, dateKey))
  }

  // 「其他日期」分頁（獨立於上方逐日 sheet 之外的分組區塊）
  for (const dir of ['up', 'down']) {
    sheets.push(buildOtherDateSheet(dir, otherDateCarsByDir[dir] ?? []))
  }

  // 其他交通不分日期（依報名答案判斷，跟原本單日行為一致）
  sheets.push(buildOtherTransportSheet())

  return sheets.filter(Boolean)
}

export function exportCarrangement(input) {
  const sheets = buildCarrangementSheets(input)
  if (sheets.length === 0) {
    alert('沒有任何車輛可匯出')
    return
  }

  downloadXlsx(sheets, safeFileName(`${input.event?.name ?? '活動'}_分車名單`) + '.xlsx')
}
