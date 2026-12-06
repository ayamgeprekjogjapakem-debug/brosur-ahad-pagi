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
  const search = (searchParams.get('search') || '').trim().toLowerCase();
  const juzFilter = searchParams.get('juz')?.trim() || '';
  const kelompokFilter = searchParams.get('kelompok_id')?.trim() || '';
  const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
  const limit = Math.min(100, Math.max(5, parseInt(searchParams.get('limit') || '20', 10) || 20));

  const catalogMatch = KITAB_CATALOG.find((k) => k.id === slugStr);

  // Coba jalur cepat kolom terindeks `kitab_slug`
  let allMatchedItems: any[] | null = null;
  const cachedKey = `api:hadist:kitab_items:${slugStr}`;

  allMatchedItems = await getOrSetCachedValue(
    cachedKey,
    60 * 1000,
    async () => {
      // Coba filter SQL kitab_slug terlebih dulu
      const probe = await supabase
        .from('hadist_brosur')
        .select('id')
        .eq('kitab_slug', slugStr)
        .limit(1);

      const useSlugCol = !probe.error;
      const rows: any[] = [];
      let from = 0;
      const pageSize = 1000;

      while (true) {
        let q = supabase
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
            juz,
            halaman,
            no_hadist,
            rawi_teratas,
            status_hadist,
            sumber_jenis,
            nama_surat,
            no_ayat,
            catatan,
            created_at,
            kelompok_hadist(id, nama_kelompok, warna_badge)
          `
          );

        if (useSlugCol) {
          if (slugStr === 'lainnya') {
            const tisahSlugs = KITAB_CATALOG.filter((k) => k.isKutubutTisah).map((k) => k.id);
            q = q.not('kitab_slug', 'in', `(${['al-quran', ...tisahSlugs].join(',')})`);
          } else {
            q = q.eq('kitab_slug', slugStr);
          }
        }

        const { data, error } = await q.order('id', { ascending: true }).range(from, from + pageSize - 1);
        if (error || !data || data.length === 0) break;

        if (useSlugCol) {
          rows.push(...data);
        } else {
          for (const it of data as any[]) {
            const resolved = resolveKitabFromRawi(
              it.rawi_kitab,
              it.sumber_jenis,
              it.perawi_sumber,
              it.nama_surat
            );
            if (slugStr === 'lainnya') {
              if (!resolved.isKutubutTisah && !resolved.isQuran) rows.push(it);
            } else if (resolved.slug === slugStr) {
              rows.push(it);
            }
          }
        }

        if (data.length < pageSize) break;
        from += pageSize;
      }

      const bMap = await fetchBrosurMapForIds(
        supabase,
        rows.map((r) => r.brosur_id)
      );

      return rows.map((it) => ({
        ...it,
        brosur: bMap.get(it.brosur_id) || null,
        _takhrij: extractTakhrijNumbers(it),
      }));
    },
    fresh
  );

  // Urutkan ketat: Juz -> Halaman -> No. Hadist -> Terjemahan
  const MAX = 9999999;
  const availableJuzSet = new Set<number>();
  for (const it of allMatchedItems) {
    if (it._takhrij?.juz) availableJuzSet.add(it._takhrij.juz);
  }
  const availableJuz = Array.from(availableJuzSet).sort((a, b) => a - b);

  // Build unique related brosurs untuk fitur Reverse DeepSeek
  const bMapFromItems = new Map<string, any>();
  for (const it of allMatchedItems) {
    if (it.brosur_id && it.brosur) bMapFromItems.set(it.brosur_id, it.brosur);
  }
  const relatedBrosurs = buildRelatedBrosursList(allMatchedItems, bMapFromItems);

  const filtered = allMatchedItems
    .filter((item) => {
      if (juzFilter && String(item._takhrij?.juz || '') !== juzFilter) return false;
      if (kelompokFilter === 'none' && item.kelompok_id) return false;
      if (kelompokFilter && kelompokFilter !== 'all' && kelompokFilter !== 'none') {
        if (item.kelompok_id !== kelompokFilter) return false;
      }
      if (!search) return true;
      const t = item._takhrij || {};
      return (
        (item.kutipan_arab || '').toLowerCase().includes(search) ||
        (item.terjemahan || '').toLowerCase().includes(search) ||
        (item.perawi_sumber || '').toLowerCase().includes(search) ||
        (item.rawi_teratas || '').toLowerCase().includes(search) ||
        (item.brosur?.judul || '').toLowerCase().includes(search) ||
        String(t.juz || '').includes(search) ||
        String(t.hal || '').includes(search) ||
        String(t.no || '').includes(search)
      );
    })
    .sort((a, b) => {
      const ta = a._takhrij || { juz: null, hal: null, no: null };
      const tb = b._takhrij || { juz: null, hal: null, no: null };
      const jDiff = (ta.juz ?? MAX) - (tb.juz ?? MAX);
      if (jDiff !== 0) return jDiff;
      const hDiff = (ta.hal ?? MAX) - (tb.hal ?? MAX);
      if (hDiff !== 0) return hDiff;
      const nDiff = (ta.no ?? MAX) - (tb.no ?? MAX);
      if (nDiff !== 0) return nDiff;
      return (a.terjemahan || '').localeCompare(b.terjemahan || '');
    });

  const total = filtered.length;
  const startIdx = (page - 1) * limit;
  const pagedItems = filtered.slice(startIdx, startIdx + limit);

  const fallbackMeta =
    slugStr === 'lainnya'
      ? { nama: 'Kitab Lainnya', title: "Kitab Tambahan di luar Kutubut Tis'ah" }
      : slugStr === 'tidak-dikenal'
        ? { nama: 'Sumber Tidak Dikenal', title: 'Belum Teridentifikasi Kitabnya' }
        : {
            nama:
              allMatchedItems[0]?.rawi_kitab ||
              slugStr.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
            title: `Koleksi Hadits ${slugStr.replace(/-/g, ' ')}`,
          };

  return NextResponse.json(
    {
      success: true,
      isQuran: false,
      kitab: catalogMatch || { slug: slugStr, ...fallbackMeta },
      items: pagedItems,
      totalAllInKitab: allMatchedItems.length,
      availableJuz,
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

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  try {
    const { slug } = await context.params;
    const slugStr = decodeURIComponent(String(slug || '')).toLowerCase().trim();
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
