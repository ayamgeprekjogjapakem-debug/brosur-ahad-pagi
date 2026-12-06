import { NextRequest, NextResponse } from 'next/server';
import { getOrSetCachedValue, PUBLIC_CACHE_HEADERS } from '@/utils/hadistCache';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const footnoteId = (searchParams.get('footnote_id') || '').trim();

    if (footnoteId) {
      if (!/^\d+$/.test(footnoteId)) {
        return NextResponse.json({ success: false, error: 'footnote_id tidak valid' }, { status: 400 });
      }
      const noteText = await getOrSetCachedValue(
        `api:quran:kemenag_fn:${footnoteId}`,
        24 * 60 * 60 * 1000,
        async () => {
          const res = await fetch(`https://api.quran.com/api/v4/foot_notes/${footnoteId}`, {
            signal: AbortSignal.timeout(10000),
          });
          if (!res.ok) return '';
          const json = await res.json();
          return String(json?.foot_note?.text || '').replace(/^\*\s*/, '').trim();
        },
        false
      );

      return NextResponse.json(
        { success: true, id: footnoteId, text: noteText },
        { headers: PUBLIC_CACHE_HEADERS }
      );
    }

    const surahId = parseInt(searchParams.get('surah_id') || '1', 10);
    if (isNaN(surahId) || surahId < 1 || surahId > 114) {
      return NextResponse.json({ success: false, error: 'surah_id tidak valid (1-114)' }, { status: 400 });
    }

    const versesMap = await getOrSetCachedValue(
      `api:quran:kemenag_fn_surah:${surahId}`,
      24 * 60 * 60 * 1000,
      async () => {
        const res = await fetch(
          `https://api.quran.com/api/v4/verses/by_chapter/${surahId}?translations=33&per_page=300`,
          { signal: AbortSignal.timeout(12000) }
        );
        if (!res.ok) return {};
        const json = await res.json();
        const verses = Array.isArray(json?.verses) ? json.verses : [];
        const out: Record<
          number,
          { text: string; refs: Array<{ id: string; num: string }> }
        > = {};

        for (const v of verses) {
          const num = Number(v?.verse_number);
          const rawText = String(v?.translations?.[0]?.text || '');
          if (!num || !rawText) continue;

          const refs: Array<{ id: string; num: string }> = [];
          const regex = /<sup\s+foot_note=(\d+)[^>]*>(\d+)<\/sup>/gi;
          let m: RegExpExecArray | null;
          while ((m = regex.exec(rawText)) !== null) {
            refs.push({ id: m[1], num: m[2] });
          }

          if (refs.length > 0) {
            // Ubah <sup foot_note=134955>1</sup> menjadi token [[fn:134955:1]] agar aman dirender React
            const tokenized = rawText
              .replace(/<sup\s+foot_note=(\d+)[^>]*>(\d+)<\/sup>/gi, '[[fn:$1:$2]]')
              .replace(/<[^>]+>/g, '')
              .trim();
            out[num] = { text: tokenized, refs };
          }
        }
        return out;
      },
      false
    );

    return NextResponse.json(
      { success: true, surah_id: surahId, verses: versesMap },
      { headers: PUBLIC_CACHE_HEADERS }
    );
  } catch (err: any) {
    console.warn('Warning GET /api/quran/footnotes:', err?.message || err);
    return NextResponse.json({ success: true, verses: {} });
  }
}
