// 職責：活動「地點標籤」的選項與預設值（決定活動管理的中台／精舍／其他分頁，和介紹頁上的地點標示）

/** 下拉選單選項；templeName＝這間精舍的名稱 */
export function locationTagOptions(templeName) {
  return [
    { value: 'zhongtai',  label: '📍 中台禪寺' },
    { value: 'tianxiang', label: '📍 天祥寶塔禪寺' },
    { value: 'puyi',      label: `📍 ${templeName || '精舍'}` },   // 代號沿用 puyi，各精舍都代表「自己的精舍」
    { value: 'other',     label: '📍 其他（以「地點」欄文字為主）' },
  ]
}

/** 新增活動用：使用者選過就照他選的；沒選過依活動類型判斷（精舍活動→精舍，外出活動→中台） */
export function resolveLocationTag({ location_tag, event_type } = {}) {
  return location_tag || (event_type === 'temple' ? 'puyi' : 'zhongtai')
}
