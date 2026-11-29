import { SupabaseClient } from '@supabase/supabase-js';

export async function ensureAllSurahMetadata(supabase: SupabaseClient): Promise<any[]> {
  const { data: localSurahs } = await supabase
    .from('quran_surah')
    .select('id, nama_latin, nama_arab, jumlah_ayat, tempat_turun, arti')
    .order('id', { ascending: true });

  if (localSurahs && localSurahs.length >= 114) {
    return localSurahs;
  }

  try {
    const res = await fetch('https://equran.id/api/v2/surat', {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return localSurahs || [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];
    if (list.length === 0) return localSurahs || [];

    const payload = list.map((s: any) => ({
      id: s.nomor,
      nama_latin: s.namaLatin,
      nama_arab: s.nama,
      jumlah_ayat: s.jumlahAyat,
      tempat_turun: s.tempatTurun || 'Mekah',
      arti: s.arti || '',
      deskripsi: s.deskripsi || '',
      audio_url: s.audioFull ? Object.values(s.audioFull)[0] : null,
    }));

    await supabase.from('quran_surah').upsert(payload, { onConflict: 'id' });

    const { data: refreshed } = await supabase
      .from('quran_surah')
      .select('id, nama_latin, nama_arab, jumlah_ayat, tempat_turun, arti')
      .order('id', { ascending: true });
    return refreshed || payload;
  } catch (e) {
    console.warn('Warning ensuring quran_surah metadata:', e);
    return localSurahs || [];
  }
}

export async function ensureSurahAyatsSeeded(
  supabase: SupabaseClient,
  surahId: number
): Promise<any[]> {
  const { data: existingAyats } = await supabase
    .from('quran_ayat')
    .select('id, surah_id, nomor_ayat, teks_arab, teks_latin, teks_indonesia')
    .eq('surah_id', surahId)
    .order('nomor_ayat', { ascending: true });

  if (existingAyats && existingAyats.length > 0) {
    return existingAyats;
  }

  try {
    const res = await fetch(`https://equran.id/api/v2/surat/${surahId}`, {
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const d = json?.data;
    if (!d || !Array.isArray(d.ayat)) return [];

    await supabase.from('quran_surah').upsert(
      {
        id: d.nomor,
        nama_latin: d.namaLatin,
        nama_arab: d.nama,
        jumlah_ayat: d.jumlahAyat,
        tempat_turun: d.tempatTurun || 'Mekah',
        arti: d.arti || '',
        deskripsi: d.deskripsi || '',
        audio_url: d.audioFull ? Object.values(d.audioFull)[0] : null,
      },
      { onConflict: 'id' }
    );

    const rows = d.ayat.map((a: any) => ({
      surah_id: d.nomor,
      nomor_ayat: a.nomorAyat,
      teks_arab: a.teksArab,
      teks_latin: a.teksLatin || '',
      teks_indonesia: a.teksIndonesia || '',
      audio_url: a.audio ? Object.values(a.audio)[0] : null,
    }));

    await supabase.from('quran_ayat').delete().eq('surah_id', d.nomor);
    const { data: inserted } = await supabase
      .from('quran_ayat')
      .insert(rows)
      .select('id, surah_id, nomor_ayat, teks_arab, teks_latin, teks_indonesia');

    return (inserted || rows).sort((a: any, b: any) => a.nomor_ayat - b.nomor_ayat);
  } catch (e) {
    console.warn(`Warning seeding quran_ayat for surah ${surahId}:`, e);
    return [];
  }
}
