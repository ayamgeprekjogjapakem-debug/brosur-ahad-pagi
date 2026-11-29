-- Menambahkan kolom opsional brosur_slug pada tabel public.pengumuman
ALTER TABLE public.pengumuman
  ADD COLUMN IF NOT EXISTS brosur_slug TEXT;
