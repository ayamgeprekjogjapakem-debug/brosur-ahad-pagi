import { createAdminClient } from '@/utils/supabase/admin';

/**
 * Mencari satu baris brosur secara fleksibel berdasarkan slug/id URL dan tahun opsional.
 * Mendukung format slug lengkap (BAP-(Brosur-Ahad-Pagi)-2026-...),
 * slug hasil sanitasi tanpa tanda kurung (bap-brosur-ahad-pagi-2026-...),
 * slug judul bersih (andad-menurut-ibnu-abbas), maupun ID brosur.
 */
export async function findBrosurBySlugAndYear(
  rawSlug: string,
  yearParam?: string,
  selectFields = '*'
): Promise<any | null> {
  const supabase = createAdminClient();
  const slug = decodeURIComponent(rawSlug || '').trim();
  if (!slug) return null;

  const decodedYear = yearParam ? decodeURIComponent(yearParam).trim() : '';
  const parsedYear = decodedYear && /^\d{4}$/.test(decodedYear) ? parseInt(decodedYear, 10) : null;
  const textCategoryWildcard = decodedYear && !parsedYear ? decodedYear.replace(/-/g, '%') : null;
  const underscoreSlug = slug.replace(/-/g, '_');

  // 1. Exact match pada slug atau id terlebih dahulu
  const { data: exactMatch } = await supabase
    .from('brosur')
    .select(selectFields)
    .or(`slug.eq.${slug},id.eq.${slug},id.eq.${underscoreSlug}`)
    .limit(1)
    .maybeSingle();

  if (exactMatch) return exactMatch;

  // 2. Normalisasi prefix BAP-(Brosur-Ahad-Pagi)- atau bap-brosur-ahad-pagi-
  const withoutPrefix = slug
    .replace(/^BAP-\(Brosur-Ahad-Pagi\)-/i, '')
    .replace(/^bap-brosur-ahad-pagi-/i, '')
    .trim();

  const slugWildcard = withoutPrefix.replace(/[^a-zA-Z0-9%-]/g, '%');
  const idWildcard = withoutPrefix.replace(/-/g, '_').replace(/[^a-zA-Z0-9%_]/g, '%');
  const fullTitleWildcard = withoutPrefix.replace(/-/g, '%').replace(/[^a-zA-Z0-9%]/g, '%');

  const runFilteredQuery = async (orFilters: string, withYear: boolean) => {
    if (!orFilters) return null;
    let q = supabase.from('brosur').select(selectFields);
    if (withYear && parsedYear) {
      q = q.eq('tahun', parsedYear);
    } else if (withYear && textCategoryWildcard) {
      q = q.ilike('tahun', `%${textCategoryWildcard}%`);
    }
    const { data } = await q.or(orFilters).limit(1).maybeSingle();
    return data || null;
  };

  // 2a. Prioritas utama: cocokkan slug/id/judul lengkap (termasuk tanggal seperti 20170305a-2007)
  if (withoutPrefix) {
    const specificOrFilters = [
      slugWildcard ? `slug.ilike.%${slugWildcard}%` : '',
      idWildcard ? `id.ilike.%${idWildcard}%` : '',
      fullTitleWildcard ? `judul.ilike.%${fullTitleWildcard}%` : '',
    ]
      .filter(Boolean)
      .join(',');

    if (parsedYear || textCategoryWildcard) {
      const specificYearMatch = await runFilteredQuery(specificOrFilters, true);
      if (specificYearMatch) return specificYearMatch;
    }
    const specificGlobalMatch = await runFilteredQuery(specificOrFilters, false);
    if (specificGlobalMatch) return specificGlobalMatch;
  }

  // 3. Fallback: hapus awalan tahun/tanggal (misal untuk URL judul bersih tanpa tanggal)
  const withoutYear = withoutPrefix
    .replace(/^\d{8}[a-z]?-?/i, '')
    .replace(/^\d{4}-/i, '')
    .trim();

  // Hindari fallback ke angka generik seperti "2007" saja yang ada di banyak brosur
  const isMeaningfulWithoutYear = Boolean(withoutYear) && !/^\d+$/.test(withoutYear);

  if (isMeaningfulWithoutYear) {
    const titleWildcard = withoutYear.replace(/-/g, '%').replace(/[^a-zA-Z0-9%]/g, '%');
    const fallbackOrFilters = [
      `slug.ilike.%${withoutYear}%`,
      titleWildcard ? `judul.ilike.%${titleWildcard}%` : '',
    ]
      .filter(Boolean)
      .join(',');

    if (parsedYear || textCategoryWildcard) {
      const yearMatch = await runFilteredQuery(fallbackOrFilters, true);
      if (yearMatch) return yearMatch;
    }
    const fallbackMatch = await runFilteredQuery(fallbackOrFilters, false);
    if (fallbackMatch) return fallbackMatch;
  }

  return null;
}
