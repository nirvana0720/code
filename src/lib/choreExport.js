// 職責：排坡頁的兩份 Excel：分坡名單（每個坡務一頁，A4 直式）、坡務總表（小組長各一頁＋總領隊，A4 橫式）
import { STYLE, colName, downloadXlsx } from './styledXlsx/writer'
import { printSheet, titleRows, gridRows, rowHeight } from './styledXlsx/table'
import { formatPhone, safeFileName } from './styledXlsx/format'

const GENDER = { male: '男', female: '女' }
const cell = (v, s) => ({ v, s })
const membersOf = (chore, membersBySession) =>
  (membersBySession[chore.session] || []).filter(m => m.chore_id === chore.chore_id)
const timesOf = (event, session) => session === '上午'
  ? { checkin: event?.chore_am_checkin_time || '', work: event?.chore_am_work_time || '' }
  : { checkin: event?.chore_pm_checkin_time || '', work: event?.chore_pm_work_time || '' }

// ── 分坡名單 ────────────────────────────────────────────────
const LIST_COLUMNS = [
  { header: '序號', width: 18 }, { header: '姓名', width: 20, left: true }, { header: '電話', width: 20 },
  { header: '性別', width: 21 }, { header: '上山車次', width: 24 },
]

function buildListSheet(event, chore, members) {
  const { checkin, work } = timesOf(event, chore.session)
  const label = `${chore.session}${chore.unit || chore.work_content || '坡務'}`
  // 上方坡務資料：左邊的內容跨 B、C 兩欄
  const info = [
    ['報到時間', checkin, '坡務內容', chore.work_content],
    ['出坡時間', work, '集合地點', chore.location],
    ['單位', chore.unit, '負責法師', chore.supervising_monk],
    ['精舍小組長', chore.leader_name, '負責法師電話', formatPhone(chore.supervising_monk_phone)],
    ['小組長電話', formatPhone(chore.leader_phone), '', ''],
  ]
  const widths = [18, 40, 21, 24]
  const head = titleRows(`${event?.name ?? '活動'}　分坡名單`, `${chore.session}　${chore.unit || chore.work_content || '坡務'}`, 5)
  const infoRows = info.map(([k1, v1, k2, v2]) => ({
    height: rowHeight([k1, v1, k2, v2], widths),
    cells: [cell(k1, STYLE.header), cell(v1, STYLE.left), cell('', STYLE.left), cell(k2, k2 ? STYLE.header : STYLE.left), cell(v2, STYLE.left)],
  }))
  const data = members.map((m, i) => [i + 1, m.name, formatPhone(m.phone), GENDER[m.gender] ?? '未知', m.car_name || ''])
  return {
    name: label, landscape: false,
    cols: LIST_COLUMNS.map(c => ({ width: c.width })),
    rows: [...head.rows, ...infoRows, { height: 10, cells: [] }, ...gridRows(LIST_COLUMNS, data)],
    merges: [...head.merges, ...info.map((_, i) => `B${i + 3}:C${i + 3}`)],
    freeze: { row: 9 },
    titleRows: [9, 9],
  }
}

export const buildChoreListSheets = (event, chores, membersBySession) =>
  chores.map(c => buildListSheet(event, c, membersOf(c, membersBySession)))

export function exportChoreList(event, chores, membersBySession) {
  downloadXlsx(buildChoreListSheets(event, chores, membersBySession), safeFileName(`${event?.name ?? '活動'}_分坡名單`) + '.xlsx')
}

// ── 坡務總表 ────────────────────────────────────────────────
const ROSTER_COLUMNS = [
  { header: '序', width: 5 }, { header: '精舍', width: 9 }, { header: '日期', width: 11 }, { header: '時段', width: 8 },
  { header: '男', width: 6 }, { header: '女', width: 6 }, { header: '單位', width: 11 }, { header: '負責法師', width: 13 },
  { header: '坡務內容', width: 14, left: true }, { header: '集合地點', width: 14, left: true },
  { header: '精舍\n小組長', width: 12 }, { header: '車次', width: 11 }, { header: '組員', width: 34, left: true },
]

// 依車次分組（未排車的人歸「未排車」），車次依自然排序（1車、2車、10車…）
function groupByCar(members) {
  const groups = new Map()
  for (const m of members) {
    const key = m.car_name || '未排車'
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(m.name)
  }
  return [...groups.entries()].sort((a, b) => a[0].localeCompare(b[0], 'zh-Hant', { numeric: true }))
}

/** 日期只留月／日（年份寫在副標題），讀不懂的寫法維持原樣 */
const shortDate = d => String(d ?? '').replace(/^\d{2,4}[-/](\d{1,2})[-/](\d{1,2})$/, '$1/$2')

function rosterRow(chore, i, members) {
  const count = g => members.filter(m => m.gender === g).length
  const unknown = members.length - count('male') - count('female')
  const cars = groupByCar(members)
  return [
    i + 1, chore.temple || '', shortDate(chore.chore_date), chore.session, count('male'), count('female'),
    chore.unit || '', chore.supervising_monk || '', chore.work_content || '', chore.location || '', chore.leader_name || '',
    cars.map(([car]) => car).join('\n'),
    [...cars.map(([car, names]) => `${car}：${names.join('、')}`), unknown ? `（另有 ${unknown} 人性別不明，未計入人數）` : ''].filter(Boolean).join('\n'),
  ]
}

function buildRosterSheet(event, name, who, chores, membersBySession) {
  const n = ROSTER_COLUMNS.length
  const base = printSheet({
    name, title: `${event?.name ?? '活動'}　坡務總表`,
    subtitle: [who, event?.date_start && `活動日期：${event.date_start.replaceAll('-', '/')}`].filter(Boolean).join('　　'),
    columns: ROSTER_COLUMNS, data: chores.map((c, i) => rosterRow(c, i, membersOf(c, membersBySession))),
  })
  const timeText = ['上午', '下午'].map(s => {
    const { checkin, work } = timesOf(event, s)
    return checkin || work ? [s, checkin && `報到 ${checkin}`, work && `出坡 ${work}`].filter(Boolean).join('　') : ''
  }).filter(Boolean).join('　　　')
  const [title, subtitle, header, ...body] = base.rows
  // 標題列分兩層：「人數」底下分男、女，其餘上下合併
  const top = { height: 24, cells: header.cells.map((c, i) => (i === 4 ? { ...c, v: '人數' } : i === 5 ? { ...c, v: '' } : c)) }
  const sub = { height: 24, cells: header.cells.map((c, i) => (i === 4 || i === 5 ? c : { ...c, v: '' })) }
  return {
    ...base,
    rows: [title, subtitle, { height: 26, cells: Array.from({ length: n }, (_, i) => cell(i ? '' : timeText, STYLE.center)) }, top, sub, ...body],
    merges: [...base.merges, `A3:${colName(n)}3`, 'E4:F4',
      ...ROSTER_COLUMNS.flatMap((_, i) => (i === 4 || i === 5 ? [] : [`${colName(i + 1)}4:${colName(i + 1)}5`]))],
    freeze: { row: 5 },
    titleRows: [1, 5],
  }
}

export function buildChoreRosterSheets(event, chores, membersBySession) {
  const leaders = [...new Set(chores.map(c => c.leader_name).filter(Boolean))]
  return [
    ...leaders.map(l => buildRosterSheet(event, `小組長 ${l}`, `小組長：${l}`, chores.filter(c => c.leader_name === l), membersBySession)),
    buildRosterSheet(event, '總領隊總表', '總領隊', chores, membersBySession),
  ]
}

export function exportChoreRoster(event, chores, membersBySession) {
  downloadXlsx(buildChoreRosterSheets(event, chores, membersBySession), safeFileName(`${event?.name ?? '活動'}_坡務總表`) + '.xlsx')
}
