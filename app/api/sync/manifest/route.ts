import { NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';

async function getLatestTimestamp(
  supabase: ReturnType<typeof createAdminClient>,
  table: string
): Promise<string | null> {
  // Coba kolom updated_at dahulu; fallback ke created_at jika migrasi belum dijalankan
  const primary = await supabase
    .from(table)
    .select('updated_at')
    .order('updated_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!primary.error && primary.data) {
    return (primary.data as { updated_at?: string }).updated_at ?? null;
  }

  const fallback = await supabase
    .from(table)
    .select('created_at')
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!fallback.error && fallback.data) {
    return (fallback.data as { created_at?: string }).created_at ?? null;
  }

  return null;
}

export async function GET() {
  try {
    const supabase = createAdminClient();
    const serverTime = new Date().toISOString();

    const [
      brosurCountRes,
      hadistCountRes,
      brosurLatest,
      hadistLatest,
      foldersLatest,
      kelompokLatest,
      rawiLatest,
    ] = await Promise.all([
      supabase.from('brosur').select('id', { count: 'exact', head: true }),
      supabase.from('hadist_brosur').select('id', { count: 'exact', head: true }),
      getLatestTimestamp(supabase, 'brosur'),
      getLatestTimestamp(supabase, 'hadist_brosur'),
      getLatestTimestamp(supabase, 'folders'),
      getLatestTimestamp(supabase, 'kelompok_hadist'),
      getLatestTimestamp(supabase, 'master_rawi'),
    ]);

    if (brosurCountRes.error || hadistCountRes.error) {
      const dbError = brosurCountRes.error?.message || hadistCountRes.error?.message || 'Database error';
      return NextResponse.json({ error: dbError }, { status: 500 });
    }

    const brosurTotal = brosurCountRes.count ?? 0;
    const hadistTotal = hadistCountRes.count ?? 0;
    const quranAvgBytes = 46080;
    const quranListBytes = 122880;
    const brosurAvgBytes = 25600;
    const hadistAvgBytes = 1536;

    return NextResponse.json(
      {
        schema_version: 3,
        server_time: serverTime,
        quran: {
          total: 114,
          avg_bytes: quranAvgBytes,
          list_bytes: quranListBytes,
          estimated_total_bytes: 114 * quranAvgBytes + quranListBytes,
        },
        brosur: {
          total: brosurTotal,
          latest_updated_at: brosurLatest,
          avg_bytes: brosurAvgBytes,
          estimated_total_bytes: brosurTotal * brosurAvgBytes,
        },
        hadist: {
          total: hadistTotal,
          latest_updated_at: hadistLatest,
          avg_bytes: hadistAvgBytes,
          estimated_total_bytes: hadistTotal * hadistAvgBytes,
        },
        master: {
          folders_updated_at: foldersLatest,
          kelompok_updated_at: kelompokLatest,
          rawi_updated_at: rawiLatest,
        },
      },
      {
        headers: {
          'Cache-Control': 'no-store, max-age=0',
        },
      }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat manifest sync';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
