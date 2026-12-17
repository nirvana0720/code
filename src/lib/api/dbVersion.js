// 職責：讀資料庫版本號（第 98 項 get_signup_db_version）。讀不到一律回傳 null，不丟錯、不擋任何功能。
import { supabase } from './client'

// 後台每換一頁 AdminLayout 都會重新掛載，同一位使用者只查一次；重新整理或換帳號才重查
let cache = { userId: null, promise: null }

export function getDbVersion(userId) {
  if (!cache.promise || cache.userId !== userId) {
    cache = { userId, promise: fetchDbVersion() }
  }
  return cache.promise
}

async function fetchDbVersion() {
  try {
    const { data, error } = await supabase.rpc('get_signup_db_version')
    return !error && Number.isInteger(data) ? data : null
  } catch {
    return null
  }
}
