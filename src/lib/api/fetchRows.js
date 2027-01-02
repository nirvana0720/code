// 職責：分批讀取。Supabase 單次最多回 1000 筆，超過的不會報錯、只會少給，所以可能超過的查詢都要走這裡。
// 不碰 supabase client，只負責一批一批呼叫傳進來的查詢（可單獨測試）。

export const PAGE_SIZE = 1000
const ID_BATCH = 100    // 一次用幾個編號查：太多網址會過長，整個查詢失敗
const PARALLEL = 4

/**
 * 讀完全部的列。makeQuery 要有固定且不重複的排序（最後一個 order 用唯一欄位），換批時才不會漏人或重複。
 * @param {(from:number, to:number) => PromiseLike<{data, error}>} makeQuery 例：(from, to) => supabase.from(..).select(..).order(..).range(from, to)
 * @returns {{ data: Array|null, error: object|null }} 任何一批失敗就整個算失敗，不回傳一半的資料
 */
export async function fetchAllRows(makeQuery, pageSize = PAGE_SIZE) {
  const all = []
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await makeQuery(from, from + pageSize - 1)
    if (error) return { data: null, error }
    all.push(...(data || []))
    if (!data || data.length < pageSize) return { data: all, error: null }
  }
}

/** 把編號去重、分批（刪除等寫入動作用） */
export function idBatches(ids, size = ID_BATCH) {
  const list = [...new Set((ids || []).filter(Boolean))]
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

/**
 * 用一串編號查資料：編號分批、同時最多查 4 批。每批的結果不可超過 1000 筆；結果順序不保證，需要排序請自己排。
 * @param {string[]} ids
 * @param {(batch:string[]) => PromiseLike<{data, error}>} makeQuery
 */
export async function fetchByIds(ids, makeQuery) {
  const batches = idBatches(ids)
  const all = []
  for (let i = 0; i < batches.length; i += PARALLEL) {
    const results = await Promise.all(batches.slice(i, i + PARALLEL).map(b => makeQuery(b)))
    const failed = results.find(r => r.error)
    if (failed) return { data: null, error: failed.error }
    for (const r of results) all.push(...(r.data || []))
  }
  return { data: all, error: null }
}

/** 依時間欄位新到舊；沒有時間的排最前（與資料庫的 descending 相同） */
export function sortByTimeDesc(rows, key) {
  const t = r => (r[key] ? Date.parse(r[key]) : Infinity)
  return [...rows].sort((a, b) => { const x = t(a), y = t(b); return x === y ? 0 : y > x ? 1 : -1 })
}
