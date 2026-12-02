import { NextResponse, NextRequest } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import {
  FOLDER_SORT_SETTINGS_KEY,
  normalizeFolderSortMode,
  parseFolderSortPreferences,
  resolveFolderSortMode,
  sortBrosursByFolderMode,
} from '@/utils/folderSortHelper';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const folderId = searchParams.get('folder_id');
    const sortParam = searchParams.get('sort');
    const offset = parseInt(searchParams.get('offset') || '0', 10);
    const limit = parseInt(searchParams.get('limit') || '50', 10);

    if (!folderId) {
      return NextResponse.json({ error: 'Parameter folder_id wajib disertakan' }, { status: 400 });
    }

    const supabase = await createClient();

    let sortMode = sortParam ? normalizeFolderSortMode(sortParam) : null;
    if (!sortMode) {
      const [{ data: folderRow }, { data: sortSetting }] = await Promise.all([
        supabase.from('folders').select('id, slug, name').eq('id', folderId).maybeSingle(),
        supabase.from('system_settings').select('value').eq('key', FOLDER_SORT_SETTINGS_KEY).maybeSingle(),
      ]);
      const prefs = parseFolderSortPreferences(sortSetting?.value);
      sortMode = resolveFolderSortMode(prefs, folderRow || { id: folderId });
    }

    if (sortMode === 'title_asc' || sortMode === 'title_desc') {
      const { data: allRows, error } = await supabase
        .from('brosur')
        .select('judul, slug, tahun')
        .eq('folder_id', folderId)
        .order('judul', { ascending: sortMode === 'title_asc' });

      if (error) throw error;
      const sorted = sortBrosursByFolderMode(allRows || [], sortMode);
      return NextResponse.json({
        success: true,
        sort_mode: sortMode,
        data: sorted.slice(offset, offset + limit),
      });
    }

    const { data, error } = await supabase
      .from('brosur')
      .select('judul, slug, tahun')
      .eq('folder_id', folderId)
      .order('tahun', { ascending: false })
      .order('judul', { ascending: true })
      .range(offset, offset + limit - 1);

    if (error) {
      throw error;
    }

    return NextResponse.json({ success: true, sort_mode: sortMode, data });
  } catch (error: any) {
    console.error('API /api/brosur-list Error:', error);
    return NextResponse.json({ error: error.message || 'Terjadi kesalahan internal' }, { status: 500 });
  }
}
