import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';

async function fetchDeletedRecords(
  supabase: ReturnType<typeof createAdminClient>,
  entity: 'brosur' | 'hadist_brosur',
  since: string | null
) {
  if (!since) return [];
  try {
    const { data, error } = await supabase
      .from('sync_deletions')
      .select('record_id, record_slug, deleted_at')
      .eq('entity', entity)
      .gt('deleted_at', since)
      .order('deleted_at', { ascending: true })
      .limit(1000);

    if (error || !data) return [];
    return data;
  } catch {
    return [];
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const type = (searchParams.get('type') || 'brosur').toLowerCase();
    const since = searchParams.get('since')?.trim() || null;
    const cursor = searchParams.get('cursor')?.trim() || null;
    const afterId = searchParams.get('after_id')?.trim() || null;
    const compact = searchParams.get('compact') === '1';
    const rawLimit = parseInt(searchParams.get('limit') || '100', 10);
    const serverTime = new Date().toISOString();

    if (type === 'master') {
      const [foldersRes, disabledRes, kelompokRes, rawiRes] = await Promise.all([
        supabase.from('folders').select('id, name, description, slug, created_at').order('name', { ascending: true }),
        supabase.from('system_settings').select('value').eq('key', 'disabled_folders').maybeSingle(),
        supabase.from('kelompok_hadist').select('*').order('nama_kelompok', { ascending: true }),
        supabase.from('master_rawi').select('*').order('nama_rawi', { ascending: true }),
      ]);

      let disabledList: string[] = [];
      if (disabledRes.data?.value) {
        try {
          const parsed = JSON.parse(String(disabledRes.data.value));
          if (Array.isArray(parsed)) disabledList = parsed.map(String);
        } catch {
          // ignore
        }
      }

      const visibleFolders = (foldersRes.data || []).filter((f: { id?: string; slug?: string }) => {
        const s = String(f.slug || '');
        const id = String(f.id || '');
        return !disabledList.includes(s) && !disabledList.includes(id);
      });

      return NextResponse.json(
        {
          type: 'master',
          server_time: serverTime,
          folders: visibleFolders,
          kelompok: kelompokRes.data || [],
          rawi: rawiRes.data || [],
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (type === 'brosur') {
      const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : 100, 1), 200);
      const offset = cursor ? Math.max(parseInt(cursor, 10) || 0, 0) : 0;

      const buildQuery = (timestampCol: 'updated_at' | 'created_at') => {
        let q = supabase
          .from('brosur')
          .select('id, judul, slug, tahun, konten, teks_bersih, folder_id, created_at' + (timestampCol === 'updated_at' ? ', updated_at' : ''))
          .order('tahun', { ascending: false })
          .order('id', { ascending: true })
          .range(offset, offset + limit - 1);

        if (since) {
          q = q.gt(timestampCol, since);
        }
        return q;
      };

      let res = await buildQuery('updated_at');
      if (res.error && res.error.message?.includes('updated_at')) {
        res = await buildQuery('created_at');
      }

      if (res.error) {
        return NextResponse.json({ error: res.error.message }, { status: 500 });
      }

      const items = res.data || [];
      const hasMore = items.length === limit;
      const nextCursor = hasMore ? String(offset + items.length) : null;
      const deleted = offset === 0 ? await fetchDeletedRecords(supabase, 'brosur', since) : [];

      return NextResponse.json(
        {
          type: 'brosur',
          server_time: serverTime,
          items,
          deleted,
          has_more: hasMore,
          next_cursor: nextCursor,
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (type === 'hadist') {
      const limit = Math.min(Math.max(Number.isFinite(rawLimit) ? rawLimit : 300, 1), 500);
      const offset = cursor ? Math.max(parseInt(cursor, 10) || 0, 0) : 0;

      const buildQuery = (timestampCol: 'updated_at' | 'created_at') => {
        let q = supabase
          .from('hadist_brosur')
          .select(
            `id, kelompok_id, brosur_id, kutipan_arab, terjemahan, perawi_sumber, rawi_kitab, juz, halaman, no_hadist, rawi_teratas, status_hadist, catatan, created_at${timestampCol === 'updated_at' ? ', updated_at' : ''}, kelompok_hadist(id, nama_kelompok, warna_badge)`,
            offset === 0 && !since && !afterId ? { count: 'exact' } : undefined
          )
          .order('id', { ascending: true });

        if (!since && afterId) {
          q = q.gt('id', afterId).limit(limit);
        } else {
          q = q.range(offset, offset + limit - 1);
        }

        if (since) {
          q = q.gt(timestampCol, since);
        }
        return q;
      };

      let res = await buildQuery('updated_at');
      if (res.error && res.error.message?.includes('updated_at')) {
        res = await buildQuery('created_at');
      }

      if (res.error) {
        return NextResponse.json({ error: res.error.message }, { status: 500 });
      }

      let rawItems: Record<string, unknown>[] = (res.data as unknown as Record<string, unknown>[]) || [];

      // Enrich relasi brosur secara chunked
      if (rawItems.length > 0) {
        const bIds = Array.from(
          new Set(rawItems.map((it) => String(it.brosur_id || '')).filter(Boolean))
        );
        const bMap = new Map<string, Record<string, unknown>>();
        for (let c = 0; c < bIds.length; c += 150) {
          const chunk = bIds.slice(c, c + 150);
          const { data: bList } = await supabase
            .from('brosur')
            .select('id, judul, tahun, slug, folder_id')
            .in('id', chunk);
          if (bList) {
            for (const b of bList) {
              bMap.set(String(b.id), b as Record<string, unknown>);
            }
          }
        }

        rawItems = rawItems.map((it) => {
          const rk = String(it.rawi_kitab || '').toLowerCase();
          const ps = String(it.perawi_sumber || '').toLowerCase();
          const isQuran = rk.includes('qur') || ps.startsWith('qs');
          const enriched: Record<string, unknown> = {
            ...it,
            sumber_jenis: isQuran ? 'quran' : 'hadist',
            brosur: it.brosur_id ? bMap.get(String(it.brosur_id)) || null : null,
          };
          if (!compact) return enriched;

          const leaned: Record<string, unknown> = {};
          for (const [k, v] of Object.entries(enriched)) {
            if (v !== null && v !== undefined && v !== '') {
              leaned[k] = v;
            }
          }
          return leaned;
        });
      }

      const hasMore = rawItems.length === limit;
      const lastItemId =
        rawItems.length > 0 && rawItems[rawItems.length - 1]?.id
          ? String(rawItems[rawItems.length - 1].id)
          : null;
      const nextCursor = hasMore && !afterId ? String(offset + rawItems.length) : null;
      const nextAfterId = hasMore ? lastItemId : null;
      const deleted = offset === 0 && !afterId ? await fetchDeletedRecords(supabase, 'hadist_brosur', since) : [];

      return NextResponse.json(
        {
          type: 'hadist',
          server_time: serverTime,
          items: rawItems,
          deleted,
          has_more: hasMore,
          next_cursor: nextCursor,
          next_after_id: nextAfterId,
          ...(typeof res.count === 'number' ? { total: res.count } : {}),
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    return NextResponse.json({ error: 'Invalid sync type. Use brosur, hadist, or master.' }, { status: 400 });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memuat delta sync';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
