-- ==============================================================================
-- MIGRASI 07: OFFLINE DELTA SYNC (UPDATED_AT TRIGGERS & DELETION LOG)
-- ==============================================================================
-- Menambahkan kolom updated_at otomatis dan log penghapusan (sync_deletions)
-- agar klien mobile (Flutter) cukup mengunduh perubahan delta saja tanpa
-- mengulang unduhan penuh.

-- 1. Pastikan kolom updated_at tersedia di seluruh tabel utama sinkronisasi
ALTER TABLE public.brosur
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.hadist_brosur
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.folders
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.kelompok_hadist
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

ALTER TABLE public.master_rawi
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT NOW();

-- Backfill nilai awal updated_at dari created_at bila masih NULL
UPDATE public.brosur
SET updated_at = COALESCE(updated_at, created_at, NOW())
WHERE updated_at IS NULL;

UPDATE public.hadist_brosur
SET updated_at = COALESCE(updated_at, created_at, NOW())
WHERE updated_at IS NULL;

UPDATE public.folders
SET updated_at = COALESCE(updated_at, created_at, NOW())
WHERE updated_at IS NULL;

UPDATE public.kelompok_hadist
SET updated_at = COALESCE(updated_at, created_at, NOW())
WHERE updated_at IS NULL;

UPDATE public.master_rawi
SET updated_at = COALESCE(updated_at, created_at, NOW())
WHERE updated_at IS NULL;

-- Indeks untuk query delta (?since=...) agar super cepat
CREATE INDEX IF NOT EXISTS idx_brosur_updated_at ON public.brosur(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_hadist_brosur_updated_at ON public.hadist_brosur(updated_at DESC);

-- 2. Trigger Function otomatis memperbarui updated_at setiap UPDATE
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_touch_updated_at_brosur ON public.brosur;
CREATE TRIGGER trg_touch_updated_at_brosur
  BEFORE UPDATE ON public.brosur
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_touch_updated_at_hadist_brosur ON public.hadist_brosur;
CREATE TRIGGER trg_touch_updated_at_hadist_brosur
  BEFORE UPDATE ON public.hadist_brosur
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_touch_updated_at_folders ON public.folders;
CREATE TRIGGER trg_touch_updated_at_folders
  BEFORE UPDATE ON public.folders
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_touch_updated_at_kelompok_hadist ON public.kelompok_hadist;
CREATE TRIGGER trg_touch_updated_at_kelompok_hadist
  BEFORE UPDATE ON public.kelompok_hadist
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

DROP TRIGGER IF EXISTS trg_touch_updated_at_master_rawi ON public.master_rawi;
CREATE TRIGGER trg_touch_updated_at_master_rawi
  BEFORE UPDATE ON public.master_rawi
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- 3. Log penghapusan (Sync Deletions) agar klien offline bisa menghapus data usang
CREATE TABLE IF NOT EXISTS public.sync_deletions (
  id BIGSERIAL PRIMARY KEY,
  entity TEXT NOT NULL, -- 'brosur' | 'hadist_brosur'
  record_id TEXT NOT NULL,
  record_slug TEXT,
  deleted_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sync_deletions_entity_time
  ON public.sync_deletions(entity, deleted_at DESC);

ALTER TABLE public.sync_deletions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Allow public read on sync_deletions" ON public.sync_deletions;
CREATE POLICY "Allow public read on sync_deletions"
  ON public.sync_deletions FOR SELECT TO public USING (true);

DROP POLICY IF EXISTS "Allow service write on sync_deletions" ON public.sync_deletions;
CREATE POLICY "Allow service write on sync_deletions"
  ON public.sync_deletions FOR ALL TO authenticated
  USING (true) WITH CHECK (true);

CREATE OR REPLACE FUNCTION public.log_brosur_deletion()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.sync_deletions (entity, record_id, record_slug, deleted_at)
  VALUES ('brosur', OLD.id::TEXT, OLD.slug, NOW());
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_log_brosur_deletion ON public.brosur;
CREATE TRIGGER trg_log_brosur_deletion
  AFTER DELETE ON public.brosur
  FOR EACH ROW EXECUTE FUNCTION public.log_brosur_deletion();

CREATE OR REPLACE FUNCTION public.log_hadist_deletion()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.sync_deletions (entity, record_id, record_slug, deleted_at)
  VALUES ('hadist_brosur', OLD.id::TEXT, NULL, NOW());
  RETURN OLD;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_log_hadist_deletion ON public.hadist_brosur;
CREATE TRIGGER trg_log_hadist_deletion
  AFTER DELETE ON public.hadist_brosur
  FOR EACH ROW EXECUTE FUNCTION public.log_hadist_deletion();
