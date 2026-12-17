// 職責：純函式，比對資料庫版本與網站需要的版本，決定要不要提醒、提醒什麼。
// 不負責：查資料庫（src/lib/api/dbVersion.js）、畫面（src/components/DbVersionBanner.jsx）。

/**
 * @param {number|null} have 資料庫目前項次；null＝讀不到
 * @param {{REQUIRED:number, FILES:Object}} required 見 src/config/dbRequired.js
 * @returns {string|null} 提醒文字；null＝不用提醒
 */
export function buildDbVersionMessage(have, required) {
  const need = required?.REQUIRED
  if (!need) return null
  const label = n => `第 ${n} 項${required.FILES?.[n] ? ` ${required.FILES[n]}` : ''}`

  if (!Number.isInteger(have)) {
    return `無法確認資料庫版本，可能還缺${label(need)}。請截圖聯絡系統開發人員，其他功能可照常使用。`
  }
  if (have >= need) return null

  const missing = []
  for (let n = have + 1; n <= need; n++) missing.push(label(n))
  return `資料庫需要更新，還缺：${missing.join('、')}。請截圖聯絡系統開發人員，部分新功能在更新前可能無法使用。`
}
