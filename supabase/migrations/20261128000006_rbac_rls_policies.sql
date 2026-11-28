-- ==============================================================================
-- MIGRASI RBAC & ROW LEVEL SECURITY (RLS)
-- Aturan Routing & Hak Akses:
--   - role = 'admin'       -> /admin
--   - role = 'superadmin'  -> /dashboard  (menerima 'superadmin', 'super-admin', 'super_admin')
--   - role = 'user'        -> / (hanya akses baca publik)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. FUNGSI HELPER ROLE & ROUTE (SECURITY DEFINER agar bebas rekursi RLS)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.normalize_app_role(raw_role TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT CASE
    WHEN lower(trim(coalesce(raw_role, ''))) IN ('superadmin', 'super-admin', 'super_admin') THEN 'superadmin'
    WHEN lower(trim(coalesce(raw_role, ''))) = 'admin' THEN 'admin'
    ELSE 'user'
  END;
$$;

CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_email TEXT := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_role TEXT;
  v_active BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RETURN 'anon';
  END IF;

  SELECT p.role, p.is_active
    INTO v_role, v_active
    FROM public.profiles p
   WHERE p.id = v_uid
      OR (v_email <> '' AND lower(p.email) = v_email)
   ORDER BY (p.id = v_uid) DESC
   LIMIT 1;

  IF v_active IS FALSE THEN
    RETURN 'inactive';
  END IF;

  IF v_role IS NOT NULL THEN
    RETURN public.normalize_app_role(v_role);
  END IF;

  -- Fallback hanya jika baris profile belum ada
  IF v_email IN (
    'admin@brosurmta.com',
    'r.wariyanto@gmail.com',
    'test_admin@brosur.id'
  ) THEN
    RETURN 'superadmin';
  END IF;

  RETURN public.normalize_app_role(coalesce(auth.jwt() -> 'user_metadata' ->> 'role', 'user'));
END;
$$;

CREATE OR REPLACE FUNCTION public.is_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_my_role() = 'superadmin';
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_my_role() = 'admin';
$$;

CREATE OR REPLACE FUNCTION public.is_admin_or_superadmin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.get_my_role() IN ('admin', 'superadmin');
$$;

-- Fungsi RPC untuk menentukan rute tujuan sesuai role:
--   role admin      -> /admin
--   role superadmin -> /dashboard
--   lainnya         -> /
CREATE OR REPLACE FUNCTION public.get_my_home_route()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE public.get_my_role()
    WHEN 'superadmin' THEN '/dashboard'
    WHEN 'admin' THEN '/admin'
    ELSE '/'
  END;
$$;

GRANT EXECUTE ON FUNCTION public.normalize_app_role(TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_role() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_superadmin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin_or_superadmin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_my_home_route() TO anon, authenticated;

-- ------------------------------------------------------------------------------
-- 2. RLS TABEL PROFILES
--    - User hanya boleh baca profil sendiri (tidak bisa ubah role/is_active)
--    - Admin (/admin) boleh kelola user & admin, tidak boleh sentuh superadmin
--    - Superadmin (/dashboard) akses penuh ke semua akun
-- ------------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on profiles" ON public.profiles;
DROP POLICY IF EXISTS "Allow public full access on profiles" ON public.profiles;
DROP POLICY IF EXISTS "profiles_select_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_insert_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_update_policy" ON public.profiles;
DROP POLICY IF EXISTS "profiles_delete_policy" ON public.profiles;

CREATE POLICY "profiles_select_policy"
ON public.profiles FOR SELECT
USING (
  auth.uid() = id
  OR lower(coalesce(email, '')) = lower(coalesce(auth.jwt() ->> 'email', ''))
  OR public.is_superadmin()
  OR (
    public.is_admin()
    AND public.normalize_app_role(role) <> 'superadmin'
  )
);

CREATE POLICY "profiles_insert_policy"
ON public.profiles FOR INSERT
WITH CHECK (
  public.is_superadmin()
  OR (
    public.is_admin()
    AND public.normalize_app_role(role) IN ('user', 'admin')
  )
);

CREATE POLICY "profiles_update_policy"
ON public.profiles FOR UPDATE
USING (
  public.is_superadmin()
  OR (
    public.is_admin()
    AND public.normalize_app_role(role) <> 'superadmin'
  )
  OR auth.uid() = id
)
WITH CHECK (
  public.is_superadmin()
  OR (
    public.is_admin()
    AND public.normalize_app_role(role) IN ('user', 'admin')
  )
  OR (
    auth.uid() = id
    AND public.normalize_app_role(role) = public.get_my_role()
  )
);

CREATE POLICY "profiles_delete_policy"
ON public.profiles FOR DELETE
USING (
  public.is_superadmin()
  OR (
    public.is_admin()
    AND public.normalize_app_role(role) <> 'superadmin'
    AND auth.uid() <> id
  )
);

-- ------------------------------------------------------------------------------
-- 3. RLS TABEL SENSITIF KHUSUS SUPERADMIN (/dashboard)
--    (Catatan: SELECT app_settings / system_settings tetap publik untuk flag UI Flutter/Web,
--     tetapi INSERT / UPDATE / DELETE hanya superadmin)
-- ------------------------------------------------------------------------------

DO $$
DECLARE
  tbl TEXT;
  superadmin_only_tables TEXT[] := ARRAY[
    'app_settings',
    'system_settings',
    'ai_knowledge_rules',
    'ai_simulator_sessions',
    'ai_query_logs',
    'blocked_ips',
    'access_logs',
    'access_codes',
    'access_code_ai_usage'
  ];
BEGIN
  FOREACH tbl IN ARRAY superadmin_only_tables LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_select" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_modify" ON public.%I;', tbl, tbl);

      IF tbl IN ('app_settings', 'system_settings', 'access_codes') THEN
        -- Dibaca oleh aplikasi publik / validasi kode akses, tulis hanya superadmin
        EXECUTE format(
          'CREATE POLICY "rbac_%s_select" ON public.%I FOR SELECT USING (true);',
          tbl, tbl
        );
      ELSE
        EXECUTE format(
          'CREATE POLICY "rbac_%s_select" ON public.%I FOR SELECT USING (public.is_superadmin());',
          tbl, tbl
        );
      END IF;

      EXECUTE format(
        'CREATE POLICY "rbac_%s_modify" ON public.%I FOR ALL USING (public.is_superadmin()) WITH CHECK (public.is_superadmin());',
        tbl, tbl
      );
    END IF;
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 4. RLS TABEL OPERASIONAL (BACA PUBLIK, KELOLA OLEH ADMIN & SUPERADMIN)
-- ------------------------------------------------------------------------------

DO $$
DECLARE
  tbl TEXT;
  content_tables TEXT[] := ARRAY[
    'folders',
    'folders_hadist',
    'brosur',
    'brosur_chunks',
    'kelompok_hadist',
    'master_rawi',
    'hadist_brosur',
    'hadist_chm',
    'hadist_chm_chunks',
    'quran_surah',
    'quran_ayat',
    'quran_sync_logs',
    'allowed_versions',
    'pengumuman',
    'materi_kajian',
    'pencarian_populer',
    'search_intent_cache'
  ];
BEGIN
  FOREACH tbl IN ARRAY content_tables LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

      EXECUTE format('DROP POLICY IF EXISTS "Allow public read access on %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Allow public read on %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Allow all on %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Allow modifications on %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Allow Admin full access on %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Allow public modify on %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Public full access to %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_select" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_insert" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_update" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_delete" ON public.%I;', tbl, tbl);

      EXECUTE format(
        'CREATE POLICY "rbac_%s_select" ON public.%I FOR SELECT USING (true);',
        tbl, tbl
      );
      EXECUTE format(
        'CREATE POLICY "rbac_%s_insert" ON public.%I FOR INSERT WITH CHECK (public.is_admin_or_superadmin());',
        tbl, tbl
      );
      EXECUTE format(
        'CREATE POLICY "rbac_%s_update" ON public.%I FOR UPDATE USING (public.is_admin_or_superadmin()) WITH CHECK (public.is_admin_or_superadmin());',
        tbl, tbl
      );
      EXECUTE format(
        'CREATE POLICY "rbac_%s_delete" ON public.%I FOR DELETE USING (public.is_admin_or_superadmin());',
        tbl, tbl
      );
    END IF;
  END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 5. RLS TABEL MASUKAN & KONSULTASI (KIRIM PUBLIK, BACA/KELOLA ADMIN & SUPERADMIN)
-- ------------------------------------------------------------------------------

DO $$
DECLARE
  tbl TEXT;
  feedback_tables TEXT[] := ARRAY['masukan', 'konsultasi_hadits'];
BEGIN
  FOREACH tbl IN ARRAY feedback_tables LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Allow public insert to %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "Allow authenticated read on %s" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_insert" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_select" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_modify" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_update" ON public.%I;', tbl, tbl);
      EXECUTE format('DROP POLICY IF EXISTS "rbac_%s_delete" ON public.%I;', tbl, tbl);

      EXECUTE format(
        'CREATE POLICY "rbac_%s_insert" ON public.%I FOR INSERT WITH CHECK (true);',
        tbl, tbl
      );

      IF tbl = 'konsultasi_hadits' THEN
        EXECUTE format(
          'CREATE POLICY "rbac_%s_select" ON public.%I FOR SELECT USING (true);',
          tbl, tbl
        );
      ELSE
        EXECUTE format(
          'CREATE POLICY "rbac_%s_select" ON public.%I FOR SELECT USING (public.is_admin_or_superadmin());',
          tbl, tbl
        );
      END IF;

      EXECUTE format(
        'CREATE POLICY "rbac_%s_modify" ON public.%I FOR UPDATE USING (public.is_admin_or_superadmin()) WITH CHECK (public.is_admin_or_superadmin());',
        tbl, tbl
      );
      EXECUTE format(
        'CREATE POLICY "rbac_%s_delete" ON public.%I FOR DELETE USING (public.is_admin_or_superadmin());',
        tbl, tbl
      );
    END IF;
  END LOOP;
END $$;
