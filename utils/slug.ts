/**
 * Helper terpusat untuk menghasilkan dan menormalisasi slug kategori/tahun serta slug brosur.
 */

export function slugifyText(text: string): string {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-{2,}/g, '-');
}

/**
 * Menghasilkan slug untuk segmen kategori/tahun di URL `/bap/[year]`.
 * Contoh:
 * - "2026" -> "2026"
 * - "Kajian Ramadhan" -> "kajian-ramadhan"
 */
export function buildCategorySlug(categoryOrYear: string | number): string {
  const raw = String(categoryOrYear || '').trim();
  if (!raw) return '';
  return slugifyText(raw);
}

/**
 * Menghasilkan slug brosur yang bersih, huruf kecil semua, tanpa tanda kurung,
 * dan tanpa prefix panjang `BAP-(Brosur-Ahad-Pagi)-` yang berulang.
 */
export function buildBrosurSlug(judul: string): string {
  const cleanJudul = slugifyText(judul);
  return cleanJudul || 'brosur-mta';
}

/**
 * Mengurutkan daftar kategori/tahun:
 * angka tahun terbaru di atas (descending), diikuti kategori teks secara alfabetis.
 */
export function sortCategoriesAndYears(items: Array<string | number>): string[] {
  const unique = Array.from(
    new Set(items.map((item) => String(item || '').trim()).filter(Boolean))
  );

  return unique.sort((a, b) => {
    const aIsYear = /^\d{4}$/.test(a);
    const bIsYear = /^\d{4}$/.test(b);
    if (aIsYear && bIsYear) return parseInt(b, 10) - parseInt(a, 10);
    if (aIsYear) return -1;
    if (bIsYear) return 1;
    return a.localeCompare(b, 'id');
  });
}
