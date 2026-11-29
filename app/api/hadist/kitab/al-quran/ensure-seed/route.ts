import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { ensureAllSurahMetadata, ensureSurahAyatsSeeded } from '@/utils/quranSeedHelper';
import { invalidateHadistCaches } from '@/utils/hadistCache';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const targetSurahId = body?.surah_id ? Number(body.surah_id) : null;
    const supabase = createAdminClient();

    const surahs = await ensureAllSurahMetadata(supabase);

    if (targetSurahId && targetSurahId >= 1 && targetSurahId <= 114) {
      const ayats = await ensureSurahAyatsSeeded(supabase, targetSurahId);
      invalidateHadistCaches();
      return NextResponse.json({
        success: true,
        seededSurahs: 1,
        ayatCount: ayats.length,
        totalSurah: surahs.length,
      });
    }

    // Cari surah mana saja yang ayatnya belum ada di quran_ayat
    const existingSurahSet = new Set<number>();
    let offset = 0;
    while (true) {
      const { data: rows } = await supabase
        .from('quran_ayat')
        .select('surah_id')
        .eq('nomor_ayat', 1)
        .order('surah_id', { ascending: true })
        .range(offset, offset + 999);
      if (!rows || rows.length === 0) break;
      for (const r of rows as any[]) {
        if (r.surah_id) existingSurahSet.add(Number(r.surah_id));
      }
      if (rows.length < 1000) break;
      offset += 1000;
    }

    const missingIds: number[] = [];
    for (let id = 1; id <= 114; id++) {
      if (!existingSurahSet.has(id)) missingIds.push(id);
    }

    let seededInRun = 0;
    // Proses paralel per 8 surah agar cepat namun tetap ramah terhadap rate limit equran.id
    for (let i = 0; i < missingIds.length; i += 8) {
      const chunk = missingIds.slice(i, i + 8);
      const res = await Promise.all(
        chunk.map((id) => ensureSurahAyatsSeeded(supabase, id))
      );
      seededInRun += res.filter((arr) => arr.length > 0).length;
    }

    const { count: totalAyatCount } = await supabase
      .from('quran_ayat')
      .select('id', { count: 'exact', head: true });

    invalidateHadistCaches();

    return NextResponse.json({
      success: true,
      totalSurah: surahs.length,
      alreadyPresent: existingSurahSet.size,
      seededInRun,
      totalAyat: totalAyatCount || 0,
    });
  } catch (err: any) {
    console.error('Error POST /api/hadist/kitab/al-quran/ensure-seed:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
