-- Menambahkan dukungan SumoPod AI API Gateway pada tabel app_settings
ALTER TABLE public.app_settings
  ADD COLUMN IF NOT EXISTS sumopod_token TEXT,
  ADD COLUMN IF NOT EXISTS sumopod_base_url TEXT DEFAULT 'https://ai.sumopod.com/v1';
