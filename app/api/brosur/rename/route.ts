import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { invalidateHadistCaches } from '@/utils/hadistCache';

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const id = String(body?.id || '').trim();
    const judul = String(body?.judul || '').trim();
    const updateSlug = Boolean(body?.update_slug);

    if (!id) {
      return NextResponse.json({ success: false, error: 'ID brosur wajib diisi.' }, { status: 400 });
    }
    if (!judul) {
      return NextResponse.json({ success: false, error: 'Judul brosur tidak boleh kosong.' }, { status: 400 });
    }

    const supabase = createAdminClient();
    const patchPayload: Record<string, any> = {
      judul,
      updated_at: new Date().toISOString(),
    };

    if (updateSlug) {
      const cleanSlug = judul
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      if (cleanSlug) patchPayload.slug = cleanSlug;
    }

    const { data, error } = await supabase
      .from('brosur')
      .update(patchPayload)
      .eq('id', id)
      .select('id, judul, tahun, slug, updated_at')
      .maybeSingle();

    if (error) {
      return NextResponse.json({ success: false, error: error.message }, { status: 500 });
    }
    if (!data) {
      return NextResponse.json({ success: false, error: 'Brosur tidak ditemukan.' }, { status: 404 });
    }

    invalidateHadistCaches();

    return NextResponse.json({ success: true, brosur: data });
  } catch (err: any) {
    console.error('Error PATCH /api/brosur/rename:', err);
    return NextResponse.json({ success: false, error: err?.message || 'Gagal rename brosur.' }, { status: 500 });
  }
}
