import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import {
  extractQuranReference,
  extractTakhrijNumbers,
  KITAB_CATALOG,
  resolveKitabFromRawi,
} from '@/utils/kitabCatalog';
import { getOrSetCachedValue, PUBLIC_CACHE_HEADERS } from '@/utils/hadistCache';
import { ensureAllSurahMetadata, ensureSurahAyatsSeeded } from '@/utils/quranSeedHelper';
import { fuzzyScoreText } from '@/utils/fuzzySearch';

interface RelatedBrosurSummary {
  id: string;
  judul: string;
  tahun: number | null;
  slug: string | null;
  item_count: number;
}

async function fetchBrosurMapForIds(supabase: any, ids: string[]): Promise<Map<string, any>> {
  const bMap = new Map<string, any>();
  const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
  for (let c = 0; c < uniqueIds.length; c += 150) {
    const chunk = uniqueIds.slice(c, c + 150);
    const { data: rows } = await supabase
      .from('brosur')
      .select('id, judul, tahun, slug')
      .in('id', chunk);
    if (rows) {
      for (const b of rows as any[]) {
        bMap.set(b.id, b);
      }
    }
  }
  return bMap;
}

function buildRelatedBrosursList(items: any[], bMap: Map<string, any>): RelatedBrosurSummary[] {
  const counts = new Map<string, number>();
  for (const it of items) {
    if (!it.brosur_id) continue;
    counts.set(it.brosur_id, (counts.get(it.brosur_id) || 0) + 1);
  }
  const result: RelatedBrosurSummary[] = [];
  for (const [bId, cnt] of counts.entries()) {
    const b = bMap.get(bId);
    result.push({
      id: bId,
      judul: b?.judul || `Brosur ${bId}`,
      tahun: b?.tahun || null,
      slug: b?.slug || bId,
      item_count: cnt,
    });
  }
  result.sort((a, b) => (b.tahun || 0) - (a.tahun || 0) || b.item_count - a.item_count);
  return result;
}

async function handleQuranKitabDetail(request: NextRequest, fresh: boolean) {
  const supabase = createAdminClient();
  const { searchParams } = new URL(request.url);
  const surahIdParam = parseInt(searchParams.get('surah_id') || '1', 10);
  const activeSurahId =
    !isNaN(surahIdParam) && surahIdParam >= 1 && surahIdParam <= 114 ? surahIdParam : 1;
  const viewMode = searchParams.get('mode') === 'brosur_only' ? 'brosur_only' : 'complete';
  const search = (searchParams.get('search') || '').trim().toLowerCase();
  const kelompokFilter = searchParams.get('kelompok_id') || '';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(100, Math.max(10, parseInt(searchParams.get('limit') || '50', 10) || 50));

  const surahs = await getOrSetCachedValue(
    'api:quran:surah_list:v1',
    60 * 60 * 1000,
    () => ensureAllSurahMetadata(supabase),
    fresh
  );

  // Ambil semua rujukan Al-Qur'an dari hadist_brosur (cached 60s)
  const quranCitationsData = await getOrSetCachedValue(
    'api:hadist:quran_citations:v1',
    60 * 1000,
    async () => {
      const rows: any[] = [];
      let from = 0;
      const pageSize = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('hadist_brosur')
          .select(
            `
            id,
            kelompok_id,
            brosur_id,
            kutipan_arab,
            terjemahan,
            perawi_sumber,
            rawi_kitab,
            no_hadist,
            sumber_jenis,
            nama_surat,
            no_ayat,
            catatan,
            status_hadist,
            created_at,
            kelompok_hadist(id, nama_kelompok, warna_badge)
          `
          )
          .or("sumber_jenis.eq.quran,rawi_kitab.ilike.%qur%,perawi_sumber.ilike.qs%,nama_surat.not.is.null")
          .order('id', { ascending: true })
          .range(from, from + pageSize - 1);

        if (error || !data || data.length === 0) break;
        rows.push(...data);
        if (data.length < pageSize) break;
        from += pageSize;
      }

      const bMap = await fetchBrosurMapForIds(
        supabase,
        rows.map((r) => r.brosur_id)
      );

      const surahRefCounts: Record<number, number> = {};
      const mapped = rows.map((r) => {
        const ref = extractQuranReference(r, surahs);
        if (ref.surahId) {
          surahRefCounts[ref.surahId] = (surahRefCounts[ref.surahId] || 0) + 1;
        }
        return {
          ...r,
          brosur: bMap.get(r.brosur_id) || null,
          _quranRef: ref,
        };
      });

      const relatedBrosurs = buildRelatedBrosursList(mapped, bMap);
      return {
        items: mapped,
        surahRefCounts,
        relatedBrosurs,
      };
    },
    fresh
  );

  // Filter kelompok jika diminta
  const matchingCitations = quranCitationsData.items.filter((it: any) => {
    if (kelompokFilter === 'none') return !it.kelompok_id;
    if (kelompokFilter && kelompokFilter !== 'all') return it.kelompok_id === kelompokFilter;
    return true;
  });

  // Pastikan ayat dari surah aktif tersedia di quran_ayat (100% komplit & urut)
  const rawAyats = await getOrSetCachedValue(
    `api:quran:surah_ayats:${activeSurahId}`,
    60 * 60 * 1000,
    () => ensureSurahAyatsSeeded(supabase, activeSurahId),
    false
  );

  // Petakan notes brosur per nomor_ayat untuk Surah aktif
  const citationsForSurah = matchingCitations.filter(
    (it: any) => it._quranRef?.surahId === activeSurahId
  );

  const ayatsWithNotes = rawAyats.map((ayat: any) => {
    const nomor = Number(ayat.nomor_ayat);
    const notes = citationsForSurah.filter((c: any) => {
      const ref = c._quranRef;
      if (!ref?.ayatStart) return false;
      const start = ref.ayatStart;
      const end = ref.ayatEnd || start;
      return nomor >= start && nomor <= end;
    });
    return {
      ...ayat,
      brosur_notes: notes.map((n: any) => ({
        id: n.id,
        brosur_id: n.brosur_id,
        brosur: n.brosur,
        kelompok_id: n.kelompok_id,
        kelompok_hadist: n.kelompok_hadist,
        rawi_kitab: n.rawi_kitab,
        sumber_jenis: n.sumber_jenis,
        nama_surat: n.nama_surat,
        no_ayat: n.no_ayat || n.no_hadist,
        perawi_sumber: n.perawi_sumber,
        terjemahan_brosur: n.terjemahan,
        catatan: n.catatan,
      })),
    };
  });

  let filteredAyats = ayatsWithNotes;
  if (viewMode === 'brosur_only') {
    filteredAyats = filteredAyats.filter((a: any) => a.brosur_notes.length > 0);
  }
  if (search) {
    filteredAyats = filteredAyats
      .map((a: any) => {
        const noteFields = (a.brosur_notes || []).flatMap((n: any) => [
          n.brosur?.judul,
          n.catatan,
        ]);
        const score =
          String(a.nomor_ayat) === search
            ? 100
            : fuzzyScoreText(search, [
                String(a.nomor_ayat),
                a.teks_arab,
                a.teks_indonesia,
                a.teks_latin,
                ...noteFields,
              ]);
        return { item: a, score };
      })
      .filter((entry: any) => entry.score > 0)
      .sort((a: any, b: any) => b.score - a.score || Number(a.item.nomor_ayat) - Number(b.item.nomor_ayat))
      .map((entry: any) => entry.item);
  }

  const totalAyatsInView = filteredAyats.length;
  const startIdx = (page - 1) * limit;
  const pagedAyats = filteredAyats.slice(startIdx, startIdx + limit);

  const activeSurahMeta = surahs.find((s: any) => s.id === activeSurahId) || null;
  const unmappedCitations = matchingCitations.filter((it: any) => !it._quranRef?.surahId);

  // Cek jumlah surah yang ayatnya sudah terisi di quran_ayat
  const { count: seededAyatCount } = await supabase
    .from('quran_ayat')
    .select('id', { count: 'exact', head: true });

  return NextResponse.json(
    {
      success: true,
      isQuran: true,
      kitab: KITAB_CATALOG[0],
      activeSurah: activeSurahMeta,
      surahs: surahs.map((s: any) => ({
        ...s,
        brosur_ref_count: quranCitationsData.surahRefCounts[s.id] || 0,
      })),
      ayats: pagedAyats,
      pagination: {
        page,
        limit,
        total: totalAyatsInView,
        totalPages: Math.max(1, Math.ceil(totalAyatsInView / limit)),
      },
      stats: {
        totalSurah: surahs.length,
        totalAyatDatabase: seededAyatCount || 0,
        totalQuranCitations: quranCitationsData.items.length,
        activeSurahCitations: citationsForSurah.length,
        unmappedCount: unmappedCitations.length,
      },
      unmapped_items: unmappedCitations.slice(0, 50),
      related_brosurs: quranCitationsData.relatedBrosurs,
    },
    { headers: fresh ? { 'Cache-Control': 'no-store' } : PUBLIC_CACHE_HEADERS }
  );
}

async function handleStandardKitabDetail(request: NextRequest, slugStr: string, fresh: boolean) {
  const supabase = createAdminClient();
  const { searchParams } = new URL(request.url);
  const search = (searchParams.get('search') || '').trim();
  const juzFilter = searchParams.get('juz')?.trim() || '';
  const kelompokFilter = searchParams.get('kelompok_id')?.trim() || '';
  const isFast = searchParams.get('fast') === '1';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(100, Math.max(5, parseInt(searchParams.get('limit') || '20', 10) || 20));
  const startIdx = (page - 1) * limit;

  const catalogMatch = KITAB_CATALOG.find((k) => k.id === slugStr);
  const tisahSlugs = KITAB_CATALOG.filter((k) => k.isKutubutTisah).map((k) => k.id);

  const applyKitabFilter = (q: any) => {
    if (slugStr === 'lainnya') {
      return q.not('kitab_slug', 'in', `(${['al-quran', ...tisahSlugs].join(',')})`);
    }
    return q.eq('kitab_slug', slugStr);
  };

  // 1. Query terpaginasi langsung di PostgreSQL (1 query, tanpa menarik seluruh ribuan baris)
  let mainQuery = applyKitabFilter(
    supabase.from('hadist_brosur').select(
      `
      id,
      kelompok_id,
      brosur_id,
      kutipan_arab,
      terjemahan,
      perawi_sumber,
      rawi_kitab,
      juz,
      halaman,
      no_hadist,
      juz_num,
      halaman_num,
      no_hadist_num,
      rawi_teratas,
      status_hadist,
      sumber_jenis,
      nama_surat,
      no_ayat,
      catatan,
      created_at,
      kelompok_hadist(id, nama_kelompok, warna_badge)
    `,
      { count: 'exact' }
    )
  );

  if (juzFilter) {
    const juzNum = parseInt(juzFilter, 10);
    if (!isNaN(juzNum)) {
      mainQuery = mainQuery.eq('juz_num', juzNum);
    }
  }
  if (kelompokFilter === 'none') {
    mainQuery = mainQuery.is('kelompok_id', null);
  } else if (kelompokFilter && kelompokFilter !== 'all') {
    mainQuery = mainQuery.eq('kelompok_id', kelompokFilter);
  }
  if (search) {
    const safeSearch = search.replace(/[,()]/g, ' ').trim();
    if (safeSearch) {
      mainQuery = mainQuery.or(
        `terjemahan.ilike.%${safeSearch}%,kutipan_arab.ilike.%${safeSearch}%,perawi_sumber.ilike.%${safeSearch}%,rawi_teratas.ilike.%${safeSearch}%`
      );
    }
  }

  const [pagedRes, metaRes] = await Promise.all([
    mainQuery
      .order('juz_num', { ascending: true, nullsFirst: false })
      .order('halaman_num', { ascending: true, nullsFirst: false })
      .order('no_hadist_num', { ascending: true, nullsFirst: false })
      .order('id', { ascending: true })
      .range(startIdx, startIdx + limit - 1),
    getOrSetCachedValue(
      `api:hadist:kitab_meta:${slugStr}:v2`,
      10 * 60 * 1000,
      async () => {
        const juzSet = new Set<number>();
        let totalAll = 0;
        let from = 0;
        const pageSize = 1000;
        while (true) {
          const { data, count } = await applyKitabFilter(
            supabase.from('hadist_brosur').select('juz_num', { count: from === 0 ? 'exact' : undefined })
          )
            .order('id', { ascending: true })
            .range(from, from + pageSize - 1);
          if (from === 0 && typeof count === 'number') totalAll = count;
          if (!data || data.length === 0) break;
          for (const r of data as any[]) {
            if (typeof r.juz_num === 'number' && r.juz_num > 0) juzSet.add(r.juz_num);
          }
          if (data.length < pageSize) break;
          from += pageSize;
        }
        return {
          totalAllInKitab: totalAll,
          availableJuz: Array.from(juzSet).sort((a, b) => a - b),
        };
      },
      fresh
    ),
  ]);

  if (pagedRes.error) {
    throw new Error(pagedRes.error.message);
  }

  const rawRows = (pagedRes.data || []) as any[];
  const total = typeof pagedRes.count === 'number' ? pagedRes.count : rawRows.length;

  // 2. Ambil data brosur hanya untuk baris yang tampil di halaman aktif (1 query)
  const pageBrosurIds = rawRows.map((r) => r.brosur_id).filter(Boolean);
  const pageBrosurMap = await fetchBrosurMapForIds(supabase, pageBrosurIds);

  const pagedItems = rawRows.map((it) => ({
    ...it,
    brosur: pageBrosurMap.get(it.brosur_id) || null,
    _takhrij: extractTakhrijNumbers(it),
  }));

  // 3. Jika bukan mode fast=1, ambil related_brosurs (di-cache 10 menit)
  let relatedBrosurs: RelatedBrosurSummary[] = [];
  if (!isFast) {
    relatedBrosurs = await getOrSetCachedValue(
      `api:hadist:kitab_related_brosurs:${slugStr}:v2`,
      10 * 60 * 1000,
      async () => {
        const bIds: any[] = [];
        let from = 0;
        const pageSize = 1000;
        while (true) {
          const { data } = await applyKitabFilter(
            supabase.from('hadist_brosur').select('brosur_id')
          )
            .not('brosur_id', 'is', null)
            .order('id', { ascending: true })
            .range(from, from + pageSize - 1);
          if (!data || data.length === 0) break;
          bIds.push(...data);
          if (data.length < pageSize) break;
          from += pageSize;
        }
        const bMap = await fetchBrosurMapForIds(
          supabase,
          bIds.map((r) => r.brosur_id)
        );
        return buildRelatedBrosursList(bIds, bMap);
      },
      fresh
    );
  }

  const fallbackMeta =
    slugStr === 'lainnya'
      ? { nama: 'Kitab Lainnya', title: "Kitab Tambahan di luar Kutubut Tis'ah" }
      : slugStr === 'tidak-dikenal'
        ? { nama: 'Sumber Tidak Dikenal', title: 'Belum Teridentifikasi Kitabnya' }
        : {
            nama:
              pagedItems[0]?.rawi_kitab ||
              slugStr.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
            title: `Koleksi Hadits ${slugStr.replace(/-/g, ' ')}`,
          };

  return NextResponse.json(
    {
      success: true,
      isQuran: false,
      kitab: catalogMatch || { slug: slugStr, ...fallbackMeta },
      items: pagedItems,
      totalAllInKitab: metaRes.totalAllInKitab,
      availableJuz: metaRes.availableJuz,
      related_brosurs: relatedBrosurs,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    },
    { headers: fresh ? { 'Cache-Control': 'no-store' } : PUBLIC_CACHE_HEADERS }
  );
}

const KITAB_SLUG_ALIASES: Record<string, string> = {
  'shahih-bukhari': 'bukhari',
  'shahih-muslim': 'muslim',
  'sunan-abu-daud': 'abu-daud',
  'sunan-abu-dawud': 'abu-daud',
  'sunan-tirmidzi': 'tirmidzi',
  'sunan-at-tirmidzi': 'tirmidzi',
  'sunan-nasai': 'nasai',
  'sunan-an-nasai': 'nasai',
  'sunan-ibnu-majah': 'ibnu-majah',
  'musnad-ahmad': 'ahmad',
  'muwatha-malik': 'malik',
  'muwaththa-malik': 'malik',
  'al-muwaththa-imam-malik': 'malik',
  'sunan-darimi': 'darimi',
  'sunan-ad-darimi': 'darimi',
};

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const rawSlug = decodeURIComponent(String(slug || '')).toLowerCase().trim();
    const slugStr = KITAB_SLUG_ALIASES[rawSlug] || rawSlug;
    const { searchParams } = new URL(request.url);
    const fresh = searchParams.get('fresh') === '1';

    if (slugStr === 'al-quran' || slugStr === 'alquran' || slugStr === 'quran') {
      return handleQuranKitabDetail(request, fresh);
    }
    return handleStandardKitabDetail(request, slugStr, fresh);
  } catch (err: any) {
    console.error('Error GET /api/hadist/kitab/[slug]:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
