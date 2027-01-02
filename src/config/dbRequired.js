// 職責：這一版網站需要資料庫執行到 sql/MIGRATION_ORDER.md 的第幾項。
// 不負責：各精舍自己的設定（那些在 Vercel 環境變數；本檔各精舍不要改，自動更新會合併新版）。
// 規則：新增第 N 項 SQL 時，同一次改動把 REQUIRED 改成 N，並在 FILES 補一行。
export const DB_REQUIRED = {
  REQUIRED: 99,
  FILES: {
    98: 'add_db_version.sql',
    99: 'add_student_dharma_name.sql',
  },
}
