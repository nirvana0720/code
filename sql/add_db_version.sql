-- ============================================================
-- 第 98 項：資料庫版本號（2026-12-17，民國115年12月17日）
-- 本檔是 get_signup_db_version()／set_signup_db_version(int) 的唯一主檔，往後只在這裡原地修改。
--
-- 用途：記錄這個資料庫「已經執行到 MIGRATION_ORDER.md 的第幾項」。師父登入後台時，網站會比對需要的項次
--       （src/config/dbRequired.js），資料庫比較舊就在頁首顯示黃色提醒，避免網站自動更新後漏跑資料庫修正。
-- 規則：第 99 項起，每一支新的 SQL 檔「最後一行」都要加 SELECT set_signup_db_version(該項次);
--       號碼只升不降，也不能跳號（少跑一項就會整份停下來，並說明缺第幾項）。
-- ⚠️ 名稱刻意帶 signup：普宜的報名系統與補課系統共用同一個 Supabase，補課系統已有自己的
--       app_db_version／get_db_version／set_db_version（號碼另外計算），兩邊不可共用或互相覆蓋。
-- 使用方式：整份貼到 Supabase 的 SQL Editor 按 Run，可重複執行。
--       開頭會自動檢查第 90～97 項，缺任何一項就整份不生效；第 50～89 項請另外先跑 check_migration_version.sql 確認。
-- 影響：只新增一個單列小表格和兩支函式，不動任何學員、報名、活動資料。
-- 復原：DROP FUNCTION get_signup_db_version(); DROP FUNCTION set_signup_db_version(int); DROP TABLE signup_db_version;
-- ============================================================

-- ── 1. 先確認第 90～97 項都已執行 ────────────────────────────
DO $guard$
DECLARE
  v_missing text;
BEGIN
  SELECT string_agg('第 ' || seq || ' 項 ' || migration_file, '、' ORDER BY seq)
    INTO v_missing
  FROM (VALUES
    (90, 'add_small_car_leader_service_date.sql',
     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='head_leader' AND column_name='service_date')),
    (91, 'add_has_dormitory_flag.sql',
     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='events' AND column_name='has_dormitory')),
    (92, 'add_mountain_approval.sql',
     (SELECT count(*) FROM information_schema.columns
       WHERE (table_name='events' AND column_name IN ('needs_mountain_approval','approval_rejected_text'))
          OR (table_name='registrations' AND column_name IN ('approval_status','approval_updated_at','approval_updated_by'))) = 5
     AND COALESCE(pg_get_function_result(to_regprocedure('kiosk_get_registrations_for_student(text,uuid[])')), '') LIKE '%approval_status%'),
    (93, 'rpc_events.sql → add_event_auto_lock.sql',
     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='events' AND column_name='auto_lock_at')
     AND to_regproc('auto_lock_events') IS NOT NULL
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'auto_lock_events')),
    (94, 'add_car_change_ack.sql',
     EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='registration_changes' AND column_name='car_acked_at')),
    (95, 'rpc_events.sql → add_event_archive_and_retention.sql',
     (SELECT count(*) = 3 FROM information_schema.columns
       WHERE table_name='events' AND column_name IN ('archived_at','archived_prev_status','purged_at'))
     AND to_regclass('public.event_stats_snapshots') IS NOT NULL
     AND to_regclass('public.event_purge_log') IS NOT NULL
     AND to_regproc('snapshot_event_stats') IS NOT NULL
     AND to_regproc('purge_expired_event_data') IS NOT NULL
     AND EXISTS (SELECT 1 FROM cron.job WHERE jobname = 'purge_expired_event_data')),
    (96, 'add_dashboard_and_class_leaders.sql → rpc_dashboard.sql',
     (SELECT count(*) = 3 FROM information_schema.columns
       WHERE table_name='events' AND column_name IN ('target_count','volunteer_ratio','compare_event_id'))
     AND (SELECT count(*) = 2 FROM information_schema.columns
       WHERE table_name='registration_changes' AND column_name IN ('student_id','host_student_id'))
     AND to_regclass('public.class_leaders') IS NOT NULL
     AND to_regclass('public.dashboard_share_links') IS NOT NULL
     AND to_regprocedure('mask_name(text)') IS NOT NULL
     AND to_regprocedure('dashboard_session_ids(jsonb)') IS NOT NULL
     AND to_regprocedure('dashboard_is_in_progress(uuid)') IS NOT NULL
     AND to_regprocedure('dashboard_event_rows(uuid)') IS NOT NULL
     AND to_regprocedure('dashboard_net_cancels(uuid)') IS NOT NULL
     AND to_regprocedure('dashboard_roster()') IS NOT NULL
     AND to_regprocedure('dashboard_compare(uuid)') IS NOT NULL
     AND to_regprocedure('dashboard_event_data(uuid)') IS NOT NULL
     AND to_regprocedure('admin_get_dashboard(uuid)') IS NOT NULL
     AND to_regprocedure('admin_regenerate_dashboard_share_link()') IS NOT NULL
     AND to_regprocedure('public_dashboard_list(text)') IS NOT NULL
     AND to_regprocedure('public_dashboard_event(text,uuid)') IS NOT NULL
     AND to_regprocedure('kiosk_get_leader_overview(text)') IS NOT NULL),
    (97, 'add_ctis_export.sql',
     to_regclass('public.event_ctis_settings') IS NOT NULL
     AND to_regclass('public.ctis_column_memory') IS NOT NULL
     AND to_regclass('public.ctis_cell_overrides') IS NOT NULL
     AND EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name='students' AND column_name='ctis_student_id'))
  ) AS checks(seq, migration_file, ok)
  WHERE ok IS NOT TRUE;

  IF v_missing IS NOT NULL THEN
    RAISE EXCEPTION '還不能執行第 98 項，請先補跑：%', v_missing;
  END IF;
END
$guard$;

-- ── 2. 版本號表格（只有一列；前端讀寫都不開放） ───────────────
CREATE TABLE IF NOT EXISTS signup_db_version (
  id         int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  version    int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now()
);
COMMENT ON TABLE signup_db_version IS '資料庫已執行到 MIGRATION_ORDER.md 第幾項（單列）；前端只能透過 get_signup_db_version() 讀';
ALTER TABLE signup_db_version ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON signup_db_version FROM PUBLIC, anon, authenticated;

-- ── 3. 讀版本號（登入後台才讀得到） ──────────────────────────
CREATE OR REPLACE FUNCTION get_signup_db_version()
RETURNS int
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT version FROM signup_db_version WHERE id = 1;
$$;
REVOKE ALL ON FUNCTION get_signup_db_version() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION get_signup_db_version() TO authenticated;

-- ── 4. 設定版本號（只能在 SQL Editor 執行；只升不降、不能跳號） ──
CREATE OR REPLACE FUNCTION set_signup_db_version(p_version int)
RETURNS int
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_now int;
BEGIN
  SELECT version INTO v_now FROM signup_db_version WHERE id = 1 FOR UPDATE;
  IF v_now IS NULL THEN
    RAISE EXCEPTION '找不到版本號，請先執行第 98 項 add_db_version.sql';
  END IF;
  IF p_version IS NULL OR p_version > v_now + 1 THEN
    RAISE EXCEPTION '資料庫目前在第 % 項，請先執行第 % 項', v_now, v_now + 1;
  END IF;
  IF p_version = v_now + 1 THEN
    UPDATE signup_db_version SET version = p_version, updated_at = now() WHERE id = 1;
    v_now := p_version;
  END IF;
  RETURN v_now;
END;
$$;
REVOKE ALL ON FUNCTION set_signup_db_version(int) FROM PUBLIC, anon, authenticated;

-- ── 5. 記錄為第 98 項（已經更高就不動），並顯示目前版本 ─────────
INSERT INTO signup_db_version (id, version) VALUES (1, 98)
ON CONFLICT (id) DO UPDATE
  SET version = EXCLUDED.version, updated_at = now()
  WHERE signup_db_version.version < EXCLUDED.version;

SELECT get_signup_db_version() AS "目前資料庫版本";
