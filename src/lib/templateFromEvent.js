// 職責：「另存為範本」的純函式：把活動欄位整理成範本格式、判斷欄位是否尚未儲存、找同名範本。
// 範本欄位格式與活動清單「匯出範本」一致（不含 field_id／event_id 等活動專屬欄位）。

/** 活動動態欄位 → 範本 fields */
export function toTemplateFields(fields) {
  return (fields || []).map((f, i) => ({
    field_key: f.field_key,
    field_label: f.field_label,
    field_type: f.field_type,
    options: f.options || [],
    show_if: f.show_if || null,
    sort_order: i + 1,
    required: f.required ?? true,
    placeholder: f.placeholder || null,
    dashboard_role: f.dashboard_role || null,
    option_meta: f.option_meta || null,
  }))
}

/**
 * 多場次共用子欄位 → 範本 session_fields
 * show_if_session_ids 是這場活動的場次 ID，套到別場活動對不上，所以不存。
 */
export function toTemplateSessionFields(sessionFields) {
  return (sessionFields || []).map((f, i) => ({
    field_key: f.field_key,
    field_label: f.field_label,
    field_type: f.field_type || 'radio',
    options: f.options || [],
    show_if_period: f.show_if_period || [],
    sort_order: i + 1,
    required: f.required ?? true,
    dashboard_role: f.dashboard_role || null,
    option_meta: f.option_meta || null,
  }))
}

/** 畫面上的欄位與資料庫已存的欄位是否不同（＝還沒按「儲存欄位」） */
export function fieldsDiffer(screenFields, savedFields) {
  return JSON.stringify(toTemplateFields(screenFields)) !== JSON.stringify(toTemplateFields(savedFields))
}

/** 找同名範本（前後空白不算） */
export function findTemplateByName(templates, name) {
  const target = String(name || '').trim()
  if (!target) return null
  return (templates || []).find(t => String(t.name || '').trim() === target) || null
}
