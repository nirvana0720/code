// 職責：刷卡頁「我負責的班級」畫面用的純函式（要不要顯示整區、標題、截止文字、進度條寬度）。
// 卡片數字一律來自 leader.js 的 buildLeaderCard，這裡只做顯示用的轉換。
// 刷卡頁會載入這個檔：不可 import chart.js 或 src/components/dashboard/ 底下任何東西。
import { buildLeaderCard } from './leader.js'

const asArray = v => (Array.isArray(v) ? v : [])

/** 有職務或有「找不到的班」才顯示整區；其他（null、格式怪、都空）→ false */
export function shouldShowLeaderPanel(overview) {
  return asArray(overview?.roles).length > 0 || asArray(overview?.missing_roles).length > 0
}

/** 職務小標題：「夜間高級二 班長」／「夜間高級二 女1組 學長」 */
export function roleTitle(role) {
  const cls = role?.class_name || ''
  return role?.group_name ? `${cls} ${role.group_name} 學長` : `${cls} 班長`
}

/** 找不到班（組）的提示 */
export function missingRoleText(m) {
  const where = m?.group_name ? `${m?.class_name || ''}（${m.group_name}）` : `${m?.class_name || ''}`
  return `找不到「${where}」，請向法師確認`
}

/** 報名截止文字：已截止／今天截止／還有 N 天；沒有截止日回 null */
export function deadlineText(deadline) {
  if (!deadline?.deadline) return null
  if (deadline.closed) return '報名已截止'
  if (deadline.daysLeft === 0) return '今天報名截止'
  return `報名截止還有 ${deadline.daysLeft} 天`
}

/** 進度條寬度（%）：上限 100；沒有參與率為 0 */
export function barWidth(rate) {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return 0
  return Math.max(0, Math.min(100, rate * 100))
}

/** 百分比文字：照實顯示（可能超過 100%）；在籍為 0（rate 為 null）回 null */
export function percentText(rate) {
  if (rate === null || rate === undefined || !Number.isFinite(rate)) return null
  return `${Math.round(rate * 100)}%`
}

/**
 * 整區畫面資料；不顯示時回 null。
 * 回傳 { roles: [{ key, title, isClassLeader, cards: [buildLeaderCard 結果…] }], missing: [文字…] }
 */
export function buildLeaderPanelView(overview, today = new Date()) {
  if (!shouldShowLeaderPanel(overview)) return null
  const roles = asArray(overview.roles).map((role, i) => ({
    key: `${role?.class_name || ''}|${role?.group_name || ''}|${i}`,
    title: roleTitle(role),
    isClassLeader: role?.role === 'class_leader',
    // 格式怪的活動（不是物件）略過；名單、場次不是陣列時當成空的
    cards: asArray(role?.events)
      .filter(ev => ev && typeof ev === 'object')
      .map(ev => buildLeaderCard({ ...ev, registrations: asArray(ev.registrations), sessions: asArray(ev.sessions) }, role, today)),
  }))
  const missing = asArray(overview.missing_roles).map(missingRoleText)
  return { roles, missing }
}
