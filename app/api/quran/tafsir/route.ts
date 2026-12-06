import { NextRequest, NextResponse } from 'next/server';
import { getOrSetCachedValue, PUBLIC_CACHE_HEADERS } from '@/utils/hadistCache';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const surahId = parseInt(searchParams.get('surah_id') || '1', 10);
    if (isNaN(surahId) || surahId < 1 || surahId > 114) {
      return NextResponse.json({ success: false, error: 'surah_id tidak valid (1-114)' }, { status: 400 });
    }

    const tafsirMap = await getOrSetCachedValue(
      `api:quran:tafsir_kemenag:${surahId}`,
      24 * 60 * 60 * 1000,
      async () => {
        const res = await fetch(`https://equran.id/api/v2/tafsir/${surahId}`, {
          signal: AbortSignal.timeout(12000),
        });
        if (!res.ok) return {};
        const json = await res.json();
        const list = Array.isArray(json?.data?.tafsir) ? json.data.tafsir : [];
        const map: Record<number, string> = {};
        for (const item of list) {
          if (item?.ayat && item?.teks) {
            map[Number(item.ayat)] = String(item.teks).trim();
          }
        }
        return map;
      },
      false
    );

    return NextResponse.json(
      { success: true, surah_id: surahId, tafsir: tafsirMap },
      { headers: PUBLIC_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.warn('Warning GET /api/quran/tafsir:', err?.message || err);
    return NextResponse.json({ success: true, tafsir: {} });
  }
}
