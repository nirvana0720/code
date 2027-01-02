// 職責：學員法名（students.dharma_name，第 99 項 add_student_dharma_name.sql）的讀寫。
// 刻意跟其他學員欄位分開查：資料庫還沒執行第 99 項時，這裡失敗只會讓法名空白，不影響匯入、報名與匯出。
// （全站請照舊從 src/lib/supabase.js import）
import { supabase, chunk } from './client'

const BATCH = 200

/**
 * @param {string[]} studentIds
 * @returns {{ names: Object<string,string>, error: string|null }} names 只含有法名的人；讀不到時是空物件
 */
export async function getDharmaNames(studentIds) {
  const names = {}
  for (const batch of chunk([...new Set((studentIds || []).filter(Boolean))], BATCH)) {
    const { data, error } = await supabase.from('students').select('student_id, dharma_name').in('student_id', batch)
    if (error) {
      console.warn('[法名] 讀取失敗：', error.message)
      return { names: {}, error: '讀取法名失敗' }
    }
    for (const s of data || []) if (s.dharma_name) names[s.student_id] = s.dharma_name
  }
  return { names, error: null }
}

/**
 * 學員管理清單用：一次讀所有有法名的人（只取編號與法名，每次 1000 筆）
 * @returns {{ names: Object<string,string>, error: string|null }}
 */
export async function getAllDharmaNames() {
  const PAGE = 1000
  const names = {}
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from('students').select('student_id, dharma_name')
      .not('dharma_name', 'is', null).order('student_id', { ascending: true }).range(from, from + PAGE - 1)
    if (error) {
      console.warn('[法名] 讀取失敗：', error.message)
      return { names: {}, error: '讀取法名失敗' }
    }
    for (const s of data || []) if (s.dharma_name) names[s.student_id] = s.dharma_name
    if (!data || data.length < PAGE) return { names, error: null }
  }
}

/**
 * 匯入時存法名：只寫檔案裡有填的人，空白不會清掉原本的法名。學員必須已經在 students 裡。
 * @param {Array<{student_id, name, dharma_name}>} rows
 */
export async function saveImportedDharmaNames(rows) {
  const map = new Map()
  for (const r of rows || []) {
    const dharma_name = String(r.dharma_name ?? '').trim()
    // qr_code／name 一併帶入（值與匯入時相同）：upsert 會先檢查 NOT NULL
    if (r.student_id && r.name && dharma_name) map.set(r.student_id, { student_id: r.student_id, qr_code: r.student_id, name: r.name, dharma_name })
  }
  for (const batch of chunk([...map.values()], 500)) {
    const { error } = await supabase.from('students').upsert(batch, { onConflict: 'student_id' })
    if (error) {
      console.warn('[法名] 儲存失敗：', error.message)
      return { success: false, error: error.message }
    }
  }
  return { success: true, error: null }
}
