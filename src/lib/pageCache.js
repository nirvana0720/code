// 職責：後台清單頁「先顯示剛才看過的內容，背景再更新」用的暫存。
// 只放在這個分頁的記憶體：重新整理、關掉分頁就沒有，不寫進瀏覽器儲存空間（內有學員個資）；登出或換帳號時由 auth.jsx 清空。
// 用法：頁面打開時 readPageCache 先顯示，同時一定要重新讀一次資料庫；讀成功後 writePageCache。

const MAX_AGE_MS = 30 * 60 * 1000 // 超過 30 分鐘就不拿來顯示
const store = new Map()

export function readPageCache(key, now = Date.now()) {
  const hit = store.get(key)
  return hit && now - hit.at <= MAX_AGE_MS ? hit.value : undefined
}

export function writePageCache(key, value, now = Date.now()) {
  store.set(key, { value, at: now })
}

export function clearPageCache() {
  store.clear()
}
