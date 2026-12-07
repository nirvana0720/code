// 職責：綜合看板（推動看板、分享看板、刷卡頁幹部區）的判斷門檻設定。
// 分院要調整門檻改這裡就好，計算邏輯在 src/lib/dashboard/。

// 各班參與率低於「全體平均」× 這個比例，看板用紅色標示（0.5 = 低於平均的一半）
export const LOW_RATE_RATIO = 0.5

// 刷卡頁幹部區：某組參與率低於「全班參與率」× 這個比例，該組用黃色標示落後
export const GROUP_LAG_RATIO = 0.7

// 「照目前速度預估」：開放報名滿幾天才顯示預估，同時也是計算平均的天數
export const PROJECTION_MIN_DAYS = 7

export const DASHBOARD_CONFIG = {
  lowRateRatio: LOW_RATE_RATIO,
  groupLagRatio: GROUP_LAG_RATIO,
  projectionMinDays: PROJECTION_MIN_DAYS,
}
