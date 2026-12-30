// 職責：同一時段的坡務，各給一個分得清楚的顯示名稱（純函式）
// 規則：「單位－坡務內容」；同時段有一樣的才加「（集合地點）」；連地點都一樣就再加「第 N 項」

const text = v => String(v ?? '').replace(/\s+/g, ' ').trim()

/** @returns {{[chore_id: string]: string}} */
export function choreLabels(chores) {
  const count = names => names.reduce((m, n) => m.set(n, (m.get(n) || 0) + 1), new Map())
  const list = chores || []

  const base = list.map(c => [text(c.unit), text(c.work_content)].filter(Boolean).join('－') || '（未命名坡務）')
  const baseCount = count(base)
  const placed = list.map((c, i) => (baseCount.get(base[i]) > 1 && text(c.location) ? `${base[i]}（${text(c.location)}）` : base[i]))
  const placedCount = count(placed)

  const seen = new Map()
  return Object.fromEntries(list.map((c, i) => {
    const name = placed[i]
    if (placedCount.get(name) === 1) return [c.chore_id, name]
    seen.set(name, (seen.get(name) || 0) + 1)
    return [c.chore_id, `${name}第 ${seen.get(name)} 項`]
  }))
}
