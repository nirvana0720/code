-- ============================================================
-- 第 99 項：學員法名（2027-01-02，民國116年1月2日）
-- 用途：students 加「法名」欄。匯入上課紀錄、學員主檔時一併存下，CTIS 批次報名與取消名單自動帶入。
-- 使用方式：整份貼到 Supabase 的 SQL Editor 按 Run，可重複執行。要先執行過第 98 項，否則整份不生效。
-- 影響：只多一個可空白的欄位，不動任何現有資料；現有學員的法名要再匯入一次上課紀錄才會補上。
-- 權限：只有登入後台的人讀得到。anon 對 students 是欄位白名單（fix_students_phone_anon_leak.sql），新欄位不在內；
--       下面會檢查，萬一未登入者讀得到就整份停下來。
-- 復原：ALTER TABLE students DROP COLUMN dharma_name;（法名資料會一併刪除）
-- ============================================================

ALTER TABLE students ADD COLUMN IF NOT EXISTS dharma_name TEXT;
COMMENT ON COLUMN students.dharma_name IS '法名（匯入上課紀錄／學員主檔或編輯學員時填；空白＝NULL）；anon 讀不到';

DO $guard$
BEGIN
  IF has_column_privilege('anon', 'public.students', 'dharma_name', 'SELECT') THEN
    RAISE EXCEPTION '未登入的人讀得到 students 全部欄位，請先執行第 79 項 fix_students_phone_anon_leak.sql，再重跑本檔';
  END IF;
END
$guard$;

NOTIFY pgrst, 'reload schema';

SELECT set_signup_db_version(99);
