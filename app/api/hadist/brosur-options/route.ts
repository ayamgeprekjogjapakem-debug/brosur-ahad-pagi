import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { getOrSetCachedValue } from '@/utils/hadistCache';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const fresh = searchParams.get('fresh') === '1';

    const payload = await getOrSetCachedValue(
      'api:hadist:brosur_options:v1',
      fresh ? 0 : 5 * 60 * 1000,
      async () => {
        const supabase = createAdminClient();
        const all: any[] = [];
        let from = 0;

        while (true) {
          const { data, error } = await supabase
            .from('brosur')
            .select('id, judul, tahun, slug')
            .order('tahun', { ascending: false })
            .order('judul', { ascending: true })
            .range(from, from + 999);

          if (error) throw new Error(error.message);
          if (!data || data.length === 0) break;
          all.push(...data);
          if (data.length < 1000) break;
          from += 1000;
        }

        return { brosurs: all };
      }
    );

    return NextResponse.json(payload);
  } catch (err: any) {
    console.error('Error GET /api/hadist/brosur-options:', err);
    return NextResponse.json({ error: err.message || 'Internal Server Error' }, { status: 500 });
  }
}
