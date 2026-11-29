-- ==============================================================================
-- MIGRASI 10: INDEKS PERFORMA 100RB USER, KOLOM TERSTRUKTUR & RPC AGREGASI
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Pastikan semua kolom dasar & terstruktur tersedia di public.hadist_brosur
ALTER TABLE public.hadist_brosur
  ADD COLUMN IF NOT EXISTS perawi_sumber TEXT,
  ADD COLUMN IF NOT EXISTS catatan TEXT,
  ADD COLUMN IF NOT EXISTS rawi_kitab TEXT,
  ADD COLUMN IF NOT EXISTS juz TEXT,
  ADD COLUMN IF NOT EXISTS halaman TEXT,
  ADD COLUMN IF NOT EXISTS no_hadist TEXT,
  ADD COLUMN IF NOT EXISTS rawi_teratas TEXT,
  ADD COLUMN IF NOT EXISTS status_hadist TEXT DEFAULT 'terverifikasi',
  ADD COLUMN IF NOT EXISTS sumber_jenis TEXT DEFAULT 'hadist',
  ADD COLUMN IF NOT EXISTS nama_surat TEXT,
  ADD COLUMN IF NOT EXISTS no_ayat TEXT,
  ADD COLUMN IF NOT EXISTS kutipan_arab_gundul TEXT,
  ADD COLUMN IF NOT EXISTS kitab_slug TEXT,
  ADD COLUMN IF NOT EXISTS juz_num INT,
  ADD COLUMN IF NOT EXISTS halaman_num INT,
  ADD COLUMN IF NOT EXISTS no_hadist_num INT,
  ADD COLUMN IF NOT EXISTS quran_surah_id INT,
  ADD COLUMN IF NOT EXISTS quran_ayat_mulai INT,
  ADD COLUMN IF NOT EXISTS quran_ayat_selesai INT;

-- 2. Fungsi helper SQL: Konversi nama rawi_kitab ke slug kitab kanonik
CREATE OR REPLACE FUNCTION public.normalize_hadist_kitab_slug(
  p_raw TEXT,
  p_sumber TEXT DEFAULT NULL,
  p_perawi_sumber TEXT DEFAULT NULL,
  p_nama_surat TEXT DEFAULT NULL
) RETURNS TEXT AS $$
DECLARE
  v_raw TEXT := LOWER(TRIM(COALESCE(p_raw, '')));
  v_sumber TEXT := LOWER(TRIM(COALESCE(p_sumber, '')));
  v_ps TEXT := LOWER(TRIM(COALESCE(p_perawi_sumber, '')));
  v_surat TEXT := TRIM(COALESCE(p_nama_surat, ''));
  v_clean TEXT;
BEGIN
  IF v_sumber = 'quran'
     OR v_surat <> ''
     OR v_raw LIKE '%qur%'
     OR v_ps ~ '^q\.?s\.?\b' THEN
    RETURN 'al-quran';
  END IF;

  IF v_raw = '' OR v_raw = 'sumber tidak dikenal' OR v_raw = '-' THEN
    RETURN 'tidak-dikenal';
  END IF;

  IF v_raw ~ '(bukhari|bukhori|buchori)' THEN RETURN 'bukhari'; END IF;
  IF v_raw LIKE '%muslim%' THEN RETURN 'muslim'; END IF;
  IF v_raw ~ '(abu\s*daud|abu\s*dawud|abu\s*dawood|abudaud)' THEN RETURN 'abu-daud'; END IF;
  IF v_raw ~ '(tirmidzi|tirmidi|turmudzi)' THEN RETURN 'tirmidzi'; END IF;
  IF v_raw ~ 'nasa' THEN RETURN 'nasai'; END IF;
  IF v_raw ~ 'ibn(u)?\s*majah|ibnumajah' THEN RETURN 'ibnu-majah'; END IF;
  IF v_raw ~ '\bahmad\b' THEN RETURN 'ahmad'; END IF;
  IF v_raw ~ '(malik|muwath?th?a)' THEN RETURN 'malik'; END IF;
  IF v_raw ~ 'darimi' THEN RETURN 'darimi'; END IF;
  IF v_raw ~ 'baihaqi' THEN RETURN 'al-baihaqi'; END IF;
  IF v_raw ~ '(hakim|mustadrak)' THEN RETURN 'al-hakim'; END IF;
  IF v_raw ~ '(thabrani|tabrani)' THEN RETURN 'thabrani'; END IF;
  IF v_raw ~ 'ibn(u)?\s*hibban' THEN RETURN 'ibnu-hibban'; END IF;
  IF v_raw ~ 'ibn(u)?\s*khuzaimah' THEN RETURN 'ibnu-khuzaimah'; END IF;
  IF v_raw ~ 'dar(a|u)?quth?ni' THEN RETURN 'daraquthni'; END IF;
  IF v_raw ~ 'baghawi' THEN RETURN 'al-baghawi'; END IF;
  IF v_raw ~ 'abu\s*ya' THEN RETURN 'abu-yala'; END IF;
  IF v_raw ~ 'bazzar' THEN RETURN 'al-bazzar'; END IF;
  IF v_raw ~ 'abi\s*syaibah' THEN RETURN 'ibnu-abi-syaibah'; END IF;
  IF v_raw ~ 'abdurraz' THEN RETURN 'abdurrazzaq'; END IF;
  IF v_raw ~ 'syafi' THEN RETURN 'syafii'; END IF;

  v_clean := regexp_replace(v_raw, '^(hr\.?|imam|kitab)\s+', '', 'i');
  v_clean := regexp_replace(v_clean, '[^a-z0-9]+', '-', 'g');
  v_clean := regexp_replace(v_clean, '^-+|-+$', '', 'g');
  IF v_clean = '' THEN RETURN 'lainnya'; END IF;
  RETURN v_clean;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Helper parse integer aman
CREATE OR REPLACE FUNCTION public.safe_parse_pos_int(p_text TEXT)
RETURNS INT AS $$
DECLARE
  v_match TEXT;
  v_num BIGINT;
BEGIN
  IF p_text IS NULL OR TRIM(p_text) = '' THEN RETURN NULL; END IF;
  v_match := substring(p_text FROM '(\d+)');
  IF v_match IS NULL THEN RETURN NULL; END IF;
  v_num := v_match::BIGINT;
  IF v_num <= 0 OR v_num > 2000000000 THEN RETURN NULL; END IF;
  RETURN v_num::INT;
EXCEPTION WHEN OTHERS THEN
  RETURN NULL;
END;
$$ LANGUAGE plpgsql IMMUTABLE;

-- Trigger otomatis sinkronisasi kolom terstruktur saat INSERT / UPDATE hadist_brosur
CREATE OR REPLACE FUNCTION public.sync_hadist_structured_fields()
RETURNS TRIGGER AS $$
DECLARE
  v_slug TEXT;
  v_ayat_str TEXT;
  v_m TEXT[];
  v_surah_norm TEXT;
  v_matched_surah INT;
BEGIN
  v_slug := public.normalize_hadist_kitab_slug(NEW.rawi_kitab, NEW.sumber_jenis, NEW.perawi_sumber, NEW.nama_surat);
  NEW.kitab_slug := v_slug;

  IF v_slug = 'al-quran' THEN
    NEW.sumber_jenis := 'quran';
    IF NEW.rawi_kitab IS NULL OR TRIM(NEW.rawi_kitab) = '' THEN
      NEW.rawi_kitab := 'Al-Qur''an';
    END IF;
  ELSIF NEW.sumber_jenis IS NULL OR TRIM(NEW.sumber_jenis) = '' THEN
    NEW.sumber_jenis := 'hadist';
  END IF;

  NEW.juz_num := public.safe_parse_pos_int(
    COALESCE(NULLIF(NEW.juz, ''), substring(COALESCE(NEW.perawi_sumber, '') FROM '(?i)(?:juz|jilid)\s*[:.=]?\s*(\d+)'))
  );
  NEW.halaman_num := public.safe_parse_pos_int(
    COALESCE(NULLIF(NEW.halaman, ''), substring(COALESCE(NEW.perawi_sumber, '') FROM '(?i)(?:hal|hlm|halaman)\s*[:.=]?\s*(\d+)'))
  );
  NEW.no_hadist_num := public.safe_parse_pos_int(
    COALESCE(NULLIF(NEW.no_hadist, ''), substring(COALESCE(NEW.perawi_sumber, '') FROM '(?i)(?:no|nomor|#)\s*\.?\s*[:=]?\s*(\d+)'))
  );

  -- Ekstrak referensi Surah & Rentang Ayat jika Al-Qur'an
  IF NEW.sumber_jenis = 'quran' THEN
    -- Cek pola "surah:ayat" di no_hadist / no_ayat / perawi_sumber
    v_m := regexp_match(COALESCE(NEW.no_ayat, NEW.no_hadist, NEW.perawi_sumber, ''), '(\d{1,3})\s*:\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?');
    IF v_m IS NOT NULL AND v_m[1]::INT BETWEEN 1 AND 114 THEN
      IF NEW.quran_surah_id IS NULL THEN
        NEW.quran_surah_id := v_m[1]::INT;
      END IF;
      NEW.quran_ayat_mulai := COALESCE(NEW.quran_ayat_mulai, v_m[2]::INT);
      NEW.quran_ayat_selesai := COALESCE(NEW.quran_ayat_selesai, COALESCE(v_m[3]::INT, v_m[2]::INT));
    ELSE
      v_ayat_str := COALESCE(NEW.no_ayat, NEW.no_hadist, '');
      v_m := regexp_match(v_ayat_str, '(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?');
      IF v_m IS NOT NULL THEN
        NEW.quran_ayat_mulai := COALESCE(NEW.quran_ayat_mulai, v_m[1]::INT);
        NEW.quran_ayat_selesai := COALESCE(NEW.quran_ayat_selesai, COALESCE(v_m[2]::INT, v_m[1]::INT));
      END IF;
    END IF;

    IF NEW.quran_surah_id IS NULL AND COALESCE(NEW.nama_surat, NEW.perawi_sumber, '') <> '' THEN
      v_surah_norm := regexp_replace(LOWER(COALESCE(NULLIF(NEW.nama_surat, ''), NEW.perawi_sumber, '')), '[^a-z]', '', 'g');
      BEGIN
        SELECT qs.id INTO v_matched_surah
        FROM public.quran_surah qs
        WHERE v_surah_norm LIKE '%' || regexp_replace(LOWER(qs.nama_latin), '[^a-z]', '', 'g') || '%'
        ORDER BY LENGTH(qs.nama_latin) DESC
        LIMIT 1;
        IF v_matched_surah IS NOT NULL THEN
          NEW.quran_surah_id := v_matched_surah;
        END IF;
      EXCEPTION WHEN OTHERS THEN
        NULL;
      END;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_sync_hadist_structured_fields ON public.hadist_brosur;
CREATE TRIGGER trg_sync_hadist_structured_fields
  BEFORE INSERT OR UPDATE ON public.hadist_brosur
  FOR EACH ROW EXECUTE FUNCTION public.sync_hadist_structured_fields();

-- Backfill satu kali pada data eksisting
UPDATE public.hadist_brosur SET rawi_kitab = rawi_kitab;

-- 3. Indeks Performa Tinggi (Komposit & GIN Trigram)
CREATE INDEX IF NOT EXISTS idx_hadist_kitab_sort
  ON public.hadist_brosur (kitab_slug, juz_num NULLS LAST, halaman_num NULLS LAST, no_hadist_num NULLS LAST, id);

CREATE INDEX IF NOT EXISTS idx_hadist_quran_ref
  ON public.hadist_brosur (sumber_jenis, quran_surah_id, quran_ayat_mulai, quran_ayat_selesai)
  WHERE quran_surah_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_hadist_kelompok_created
  ON public.hadist_brosur (kelompok_id, created_at DESC, id);

CREATE INDEX IF NOT EXISTS idx_hadist_created_desc
  ON public.hadist_brosur (created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_hadist_terjemahan_trgm
  ON public.hadist_brosur USING gin (terjemahan gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_hadist_rawi_kitab_trgm
  ON public.hadist_brosur USING gin (rawi_kitab gin_trgm_ops);

CREATE INDEX IF NOT EXISTS idx_hadist_rawi_teratas_trgm
  ON public.hadist_brosur USING gin (rawi_teratas gin_trgm_ops);

-- 4. RPC Agregasi Super Cepat (< 20ms)

-- 4a. Ringkasan Dashboard Utama (/dashboard/hadist)
CREATE OR REPLACE FUNCTION public.get_hadist_dashboard_summary()
RETURNS JSON AS $$
DECLARE
  v_total BIGINT;
  v_quran BIGINT;
  v_hadist BIGINT;
  v_verified BIGINT;
  v_uncat BIGINT;
  v_top_kitab JSON;
  v_bukhari_muslim BIGINT;
  v_sunan_arbaah BIGINT;
BEGIN
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE sumber_jenis = 'quran' OR kitab_slug = 'al-quran'),
    COUNT(*) FILTER (WHERE COALESCE(sumber_jenis, 'hadist') <> 'quran' AND COALESCE(kitab_slug, '') <> 'al-quran'),
    COUNT(*) FILTER (WHERE status_hadist = 'terverifikasi'),
    COUNT(*) FILTER (WHERE kelompok_id IS NULL)
  INTO v_total, v_quran, v_hadist, v_verified, v_uncat
  FROM public.hadist_brosur;

  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)
  INTO v_top_kitab
  FROM (
    SELECT
      COALESCE(NULLIF(TRIM(rawi_kitab), ''), 'Sumber Tidak Dikenal') AS name,
      kitab_slug AS slug,
      COUNT(*)::INT AS total
    FROM public.hadist_brosur
    WHERE COALESCE(sumber_jenis, 'hadist') <> 'quran' AND COALESCE(kitab_slug, '') <> 'al-quran'
    GROUP BY COALESCE(NULLIF(TRIM(rawi_kitab), ''), 'Sumber Tidak Dikenal'), kitab_slug
    ORDER BY total DESC
    LIMIT 8
  ) t;

  SELECT
    COUNT(*) FILTER (WHERE kitab_slug IN ('bukhari', 'muslim')),
    COUNT(*) FILTER (WHERE kitab_slug IN ('abu-daud', 'tirmidzi', 'nasai', 'ibnu-majah'))
  INTO v_bukhari_muslim, v_sunan_arbaah
  FROM public.hadist_brosur;

  RETURN json_build_object(
    'totalHadist', COALESCE(v_total, 0),
    'hadistCount', COALESCE(v_hadist, 0),
    'quranCount', COALESCE(v_quran, 0),
    'verifiedCount', COALESCE(v_verified, 0),
    'uncategorizedCount', COALESCE(v_uncat, 0),
    'topKitab', v_top_kitab,
    'sourceBreakdown', json_build_object(
      'bukhariMuslim', COALESCE(v_bukhari_muslim, 0),
      'sunanArbaah', COALESCE(v_sunan_arbaah, 0),
      'quran', COALESCE(v_quran, 0),
      'lainnya', GREATEST(0, COALESCE(v_hadist, 0) - COALESCE(v_bukhari_muslim, 0) - COALESCE(v_sunan_arbaah, 0))
    )
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 4b. Ringkasan Master Kitab (/dashboard/hadist/kitab)
CREATE OR REPLACE FUNCTION public.get_kitab_summary()
RETURNS TABLE (
  kitab_slug TEXT,
  raw_sample TEXT,
  total_hadist BIGINT,
  total_brosur BIGINT
) AS $$
BEGIN
  RETURN QUERY
  SELECT
    COALESCE(h.kitab_slug, 'tidak-dikenal') AS kitab_slug,
    MIN(COALESCE(NULLIF(TRIM(h.rawi_kitab), ''), 'Sumber Tidak Dikenal')) AS raw_sample,
    COUNT(*)::BIGINT AS total_hadist,
    COUNT(DISTINCT h.brosur_id)::BIGINT AS total_brosur
  FROM public.hadist_brosur h
  GROUP BY COALESCE(h.kitab_slug, 'tidak-dikenal');
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 4c. Ringkasan Kelompok / Tema (/dashboard/hadist/kelompok)
CREATE OR REPLACE FUNCTION public.get_kelompok_summary()
RETURNS JSON AS $$
DECLARE
  v_list JSON;
  v_total BIGINT;
  v_cat BIGINT;
  v_uncat BIGINT;
  v_brosur BIGINT;
  v_unknown_kitab BIGINT;
  v_quran BIGINT;
BEGIN
  SELECT
    COUNT(*),
    COUNT(*) FILTER (WHERE kelompok_id IS NOT NULL),
    COUNT(*) FILTER (WHERE kelompok_id IS NULL),
    COUNT(DISTINCT brosur_id),
    COUNT(*) FILTER (WHERE kitab_slug = 'tidak-dikenal'),
    COUNT(*) FILTER (WHERE kitab_slug = 'al-quran' OR sumber_jenis = 'quran')
  INTO v_total, v_cat, v_uncat, v_brosur, v_unknown_kitab, v_quran
  FROM public.hadist_brosur;

  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json)
  INTO v_list
  FROM (
    SELECT
      k.id,
      k.nama_kelompok,
      k.deskripsi,
      k.warna_badge,
      k.created_at,
      json_build_object(
        'totalHadist', COALESCE(COUNT(h.id), 0),
        'totalBrosur', COALESCE(COUNT(DISTINCT h.brosur_id), 0)
      ) AS stats
    FROM public.kelompok_hadist k
    LEFT JOIN public.hadist_brosur h ON h.kelompok_id = k.id
    GROUP BY k.id, k.nama_kelompok, k.deskripsi, k.warna_badge, k.created_at
    ORDER BY k.nama_kelompok ASC
  ) t;

  RETURN json_build_object(
    'kelompok', v_list,
    'globalStats', json_build_object(
      'totalKelompok', json_array_length(v_list),
      'totalHadist', COALESCE(v_total, 0),
      'categorizedCount', COALESCE(v_cat, 0),
      'uncategorizedCount', COALESCE(v_uncat, 0),
      'totalBrosur', COALESCE(v_brosur, 0),
      'unknownKitabCount', COALESCE(v_unknown_kitab, 0),
      'quranCount', COALESCE(v_quran, 0)
    )
  );
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

-- 4d. Ringkasan Master Rawi / Rijalul Hadits (/dashboard/hadist/rijal)
CREATE OR REPLACE FUNCTION public.get_rawi_summary(p_search TEXT DEFAULT NULL)
RETURNS TABLE (
  id UUID,
  nama_rawi TEXT,
  nama_arab TEXT,
  kategori_rawi TEXT,
  thabaqat TEXT,
  kredibilitas TEXT,
  biografi TEXT,
  created_at TIMESTAMPTZ,
  total_hadist BIGINT
) AS $$
BEGIN
  RETURN QUERY
  WITH base_rawi AS (
    SELECT
      r.*,
      TRIM(regexp_replace(LOWER(r.nama_rawi), '\s+(ra\.?|r\.a\.?|radhiyallahu\s+anh\w*)$', '', 'i')) AS base_name
    FROM public.master_rawi r
    WHERE p_search IS NULL OR r.nama_rawi ILIKE '%' || p_search || '%'
  )
  SELECT
    br.id,
    br.nama_rawi,
    br.nama_arab,
    br.kategori_rawi,
    br.thabaqat,
    br.kredibilitas,
    br.biografi,
    br.created_at,
    (
      SELECT COUNT(*)
      FROM public.hadist_brosur h
      WHERE br.base_name <> '' AND (
        LOWER(COALESCE(h.rawi_teratas, '')) LIKE '%' || br.base_name || '%'
        OR (h.rawi_teratas IS NOT NULL AND TRIM(h.rawi_teratas) <> '' AND br.base_name LIKE '%' || LOWER(TRIM(h.rawi_teratas)) || '%')
        OR LOWER(COALESCE(h.rawi_kitab, '')) LIKE '%' || br.base_name || '%'
        OR LOWER(COALESCE(h.perawi_sumber, '')) LIKE '%' || br.base_name || '%'
      )
    )::BIGINT AS total_hadist
  FROM base_rawi br
  ORDER BY br.kategori_rawi ASC, br.nama_rawi ASC, br.id ASC;
END;
$$ LANGUAGE plpgsql STABLE SECURITY DEFINER;

GRANT EXECUTE ON FUNCTION public.get_hadist_dashboard_summary() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_kitab_summary() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_kelompok_summary() TO anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_rawi_summary(TEXT) TO anon, authenticated, service_role;
