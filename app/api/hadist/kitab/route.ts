import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { KITAB_CATALOG, resolveKitabFromRawi } from '@/utils/kitabCatalog';
import { getOrSetCachedValue, PUBLIC_CACHE_HEADERS } from '@/utils/hadistCache';

export interface KitabSummaryRow {
  slug: string;
  nama: string;
  title: string;
  desc: string;
  rank: number;
  isKutubutTisah: boolean;
  isQuran: boolean;
  count: number;
  brosurCount: number;
}

async function computeKitabSummary(): Promise<KitabSummaryRow[]> {
  const supabase = createAdminClient();
  const map = new Map<string, KitabSummaryRow>();

  for (const k of KITAB_CATALOG) {
    map.set(k.id, {
      slug: k.id,
      nama: k.nama,
      title: k.title,
      desc: k.desc,
      rank: k.rank,
      isKutubutTisah: k.isKutubutTisah,
      isQuran: Boolean(k.isQuran),
      count: 0,
      brosurCount: 0,
    });
  }

  // Jalur cepat 1: PostgreSQL RPC get_kitab_summary() (< 20ms)
  const { data: rpcRows, error: rpcErr } = await supabase.rpc('get_kitab_summary');
  if (!rpcErr && Array.isArray(rpcRows)) {
    for (const r of rpcRows as any[]) {
      const slug = (r.kitab_slug || '').toString().trim();
      const sample = (r.raw_sample || '').toString().trim();
      const resolved =
        slug === 'al-quran'
          ? resolveKitabFromRawi("Al-Qur'an", 'quran')
          : slug === 'tidak-dikenal'
            ? resolveKitabFromRawi('Sumber Tidak Dikenal')
            : resolveKitabFromRawi(sample || slug);

      const key = slug || resolved.slug;
      const existing = map.get(key);
      const addCount = Number(r.total_hadist || 0);
      const addBrosur = Number(r.total_brosur || 0);

      if (existing) {
        existing.count += addCount;
        existing.brosurCount += addBrosur;
      } else {
        map.set(key, {
          slug: key,
          nama: resolved.nama,
          title: resolved.title,
          desc: resolved.desc,
          rank: resolved.rank,
          isKutubutTisah: resolved.isKutubutTisah,
          isQuran: resolved.isQuran,
          count: addCount,
          brosurCount: addBrosur,
        });
      }
    }
  } else {
    // Fallback aman jika migrasi RPC belum diterapkan: proyeksi kolom minimal per 1000 baris + cache TTL
    const brosurSets = new Map<string, Set<string>>();
    let from = 0;
    const pageSize = 1000;
    while (true) {
      const { data: page, error: pErr } = await supabase
        .from('hadist_brosur')
        .select('rawi_kitab, sumber_jenis, perawi_sumber, nama_surat, brosur_id')
        .order('id', { ascending: true })
        .range(from, from + pageSize - 1);

      if (pErr || !page || page.length === 0) break;

      for (const row of page as any[]) {
        const resolved = resolveKitabFromRawi(
          row.rawi_kitab,
          row.sumber_jenis,
          row.perawi_sumber,
          row.nama_surat
        );
        const existing = map.get(resolved.slug);
        if (existing) {
          existing.count += 1;
        } else {
          map.set(resolved.slug, {
            slug: resolved.slug,
            nama: resolved.nama,
            title: resolved.title,
            desc: resolved.desc,
            rank: resolved.rank,
            isKutubutTisah: resolved.isKutubutTisah,
            isQuran: resolved.isQuran,
            count: 1,
            brosurCount: 0,
          });
        }
        if (row.brosur_id) {
          let set = brosurSets.get(resolved.slug);
          if (!set) {
            set = new Set<string>();
            brosurSets.set(resolved.slug, set);
          }
          set.add(row.brosur_id);
        }
      }

      if (page.length < pageSize) break;
      from += pageSize;
    }

    for (const [slug, set] of brosurSets.entries()) {
      const entry = map.get(slug);
      if (entry) entry.brosurCount = set.size;
    }
  }

  // Pastikan kategori Sumber Tidak Dikenal selalu muncul di urutan paling bawah
  if (!map.has('tidak-dikenal')) {
    const unk = resolveKitabFromRawi('Sumber Tidak Dikenal');
    map.set('tidak-dikenal', { ...unk, count: 0, brosurCount: 0 });
  }

  // Urutan ketat: Al-Qur'an paling atas (#0) -> Kutubut Tis'ah (#1-#9) -> Kitab lain by count -> Sumber Tidak Dikenal terakhir
  return Array.from(map.values()).sort((a, b) => {
    if (a.isQuran !== b.isQuran) return a.isQuran ? -1 : 1;
    if (a.slug === 'tidak-dikenal') return 1;
    if (b.slug === 'tidak-dikenal') return -1;
    if (a.isKutubutTisah && b.isKutubutTisah) return a.rank - b.rank;
    if (a.isKutubutTisah) return -1;
    if (b.isKutubutTisah) return 1;
    if (b.count !== a.count) return b.count - a.count;
    if (a.rank !== b.rank) return a.rank - b.rank;
    return a.nama.localeCompare(b.nama);
  });
}

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const fresh = searchParams.get('fresh') === '1';

    const kitabs = await getOrSetCachedValue(
      'api:hadist:kitab:summary:v1',
      60 * 1000,
      computeKitabSummary,
      fresh
    );

    const totalDalil = kitabs.reduce((s, k) => s + k.count, 0);
    const totalHaditsOnly = kitabs.filter(k => !k.isQuran).reduce((s, k) => s + k.count, 0);
    const quranRow = kitabs.find(k => k.isQuran);

    return NextResponse.json(
      {
        success: true,
        kitabs,
        summary: {
          totalKitab: kitabs.length,
          kitabTerisi: kitabs.filter(k => k.count > 0).length,
          totalDalil,
          totalHadits: totalHaditsOnly,
          totalQuranRujukan: quranRow?.count || 0,
        },
      },
      {
        headers: fresh ? { 'Cache-Control': 'no-store' } : PUBLIC_CACHE_HEADERS,
      }
    );
  } catch (err: any) {
    console.error('Error GET /api/hadist/kitab:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
