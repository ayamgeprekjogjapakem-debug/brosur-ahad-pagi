import { NextRequest, NextResponse } from 'next/server';
import { getOrSetCachedValue, PUBLIC_CACHE_HEADERS } from '@/utils/hadistCache';

export interface WordByWordToken {
  position: number;
  arab: string;
  transliteration: string;
  translation: string;
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const surahId = parseInt(searchParams.get('surah_id') || '1', 10);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
    const perPage = Math.min(50, Math.max(10, parseInt(searchParams.get('per_page') || '50', 10) || 50));

    if (isNaN(surahId) || surahId < 1 || surahId > 114) {
      return NextResponse.json({ success: false, error: 'surah_id tidak valid (1-114)' }, { status: 400 });
    }

    const wordsByVerse = await getOrSetCachedValue(
      `api:quran:wbw:${surahId}:p${page}:l${perPage}`,
      24 * 60 * 60 * 1000,
      async () => {
        const url = `https://api.quran.com/api/v4/verses/by_chapter/${surahId}?language=id&words=true&word_fields=text_uthmani&per_page=${perPage}&page=${page}`;
        const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
        if (!res.ok) return {};
        const json = await res.json();
        const verses = Array.isArray(json?.verses) ? json.verses : [];
        const map: Record<number, WordByWordToken[]> = {};

        for (const v of verses) {
          const verseNum = Number(v?.verse_number);
          const rawWords = Array.isArray(v?.words) ? v.words : [];
          if (!verseNum || rawWords.length === 0) continue;

          map[verseNum] = rawWords
            .filter((w: any) => w?.char_type_name === 'word')
            .map((w: any, idx: number) => ({
              position: Number(w?.position || idx + 1),
              arab: String(w?.text_uthmani || w?.text || '').trim(),
              transliteration: String(w?.transliteration?.text || '').trim(),
              translation: String(w?.translation?.text || '').trim(),
            }))
            .filter((w: WordByWordToken) => w.arab.length > 0);
        }
        return map;
      },
      false
    );

    return NextResponse.json(
      { success: true, surah_id: surahId, page, words: wordsByVerse },
      { headers: PUBLIC_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.warn('Warning GET /api/quran/words:', err?.message || err);
    return NextResponse.json({ success: true, words: {} });
  }
}
