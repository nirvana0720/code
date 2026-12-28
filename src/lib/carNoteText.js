// 職責：分車名單「備註」用的文字整理（純函式）：拿掉「要跟誰同車」的說明，其餘內容保留。
// 車已經排好，名單上不需要再寫想跟誰同車；同寮、身體狀況、飲食等照樣要印出來。
// 只影響匯出的名單，不改報名資料，也不影響自動排車依備註排同車。

const RIDE = '(?:坐?同一?[部台輛]?車|共乘|[坐搭]一?同?一車|一起(?:坐車|搭車|坐|搭|去程|回程|上山|下山))'
const TAIL = '(?:去回|來回|去程|回程|上山|下山|即可|謝謝|感恩)*'
const RIDE_RE = new RegExp(RIDE + TAIL)
// 「不要跟某人同車」這類一定要留給領隊看
const NEGATIVE = /不(?:要|可|能|想|宜|便|方便|希望|適合)?(?:與|和|跟|同|共乘|一起)|勿|無法|避免|分開|別(?:與|和|跟)/
const WISH = '(?:希望|想要?|要|需要?|請|欲|可|並|且|也|車位|安排|盡量)*'

const LEAD_RIDE = new RegExp(`^${WISH}(?:搭載|載|同行|${RIDE})(?:的?人員?|者|有|是|[:：\\s])*`)

/** 整段是不是只有人名（至少一位是這場報名的人；其餘允許一位沒報名或寫錯字的名字） */
function onlyNames(text, names) {
  let rest = text, found = false
  for (const n of [...names].sort((a, b) => b.length - a.length)) {
    if (n.length >= 2 && rest.includes(n)) { rest = rest.split(n).join('、'); found = true }
  }
  rest = rest.replace(/師兄|師姐|居士|親友|共?[\d一二三四五六七八]+[人位]|等/g, '').replace(/[、及和與跟&＆+＋（）()\s]/g, '')
  return found && (rest === '' || /^[\u4e00-\u9fff]{2,4}$/.test(rest))
}

function cleanPart(part, names) {
  const text = part.trim()
  if (!text || NEGATIVE.test(text)) return text
  // 只寫「與某某」、而且某某是這場報名的人：報名表這一題就是問「欲同車者」
  const only = text.match(/^(?:與|和|跟)\s*(.+?)(?:師兄|師姐|居士)?$/)
  if (only && names.has(only[1])) return ''
  // 「共乘某某、某某」「某某、某某共乘」
  const lead = text.match(LEAD_RIDE)
  if (lead && onlyNames(text.slice(lead[0].length), names)) return ''
  const last = text.match(new RegExp(`${RIDE}${TAIL}$`))
  if (last && onlyNames(text.slice(0, last.index), names)) return ''
  // 「同車同寮」只拿掉同車，同寮要留
  const keepRoom = text.replace(/同車[、及和與並且，]*(?=同寮)/, '').replace(/(同寮)[、及和與並且，]*同車/, '$1')
  if (keepRoom !== text) return keepRoom
  const hit = text.match(RIDE_RE)
  if (!hit) return text
  const before = text.slice(0, hit.index)
  const after = text.slice(hit.index + hit[0].length).replace(/^[\s、]+/, '')
  // 「膝蓋不好與某某同車」→ 留「膝蓋不好」；「某某同車」→ 整段拿掉；看不出句型就原樣保留
  const link = before.match(new RegExp(`${WISH}(?:與|和|跟)`))
  if (link) return [before.slice(0, link.index).trim(), after].filter(Boolean).join('，')
  if (/^[\u4e00-\u9fff]{2,4}(?:師兄|師姐|居士)?\s*$/.test(before)) return after
  return text
}

/** 「可參加法會/與某某同車」→「可參加法會」；names：這場活動報名者的姓名（Set） */
export function withoutRideNote(note, names = new Set()) {
  const pieces = String(note ?? '').split(/([/／，,。；;\n]+)/)
  let out = '', afterRide = false
  for (let i = 0; i < pieces.length; i += 2) {
    // 「共乘某某，某某」：同車說明後面只接人名的，也是同一句
    const part = afterRide && onlyNames(pieces[i], names) ? '' : cleanPart(pieces[i], names)
    if (pieces[i].trim()) afterRide = part === ''
    if (part) out += (out ? pieces[i - 1] : '') + part
  }
  return out
}
