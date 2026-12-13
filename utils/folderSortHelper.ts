export type FolderSortMode = 'default' | 'title_asc' | 'title_desc';

export const FOLDER_SORT_SETTINGS_KEY = 'folder_sort_preferences';

export type FolderSortPreferencesMap = Record<string, FolderSortMode>;

const VALID_MODES = new Set<FolderSortMode>(['default', 'title_asc', 'title_desc']);

export function normalizeFolderSortMode(value: unknown): FolderSortMode {
  if (typeof value === 'string' && VALID_MODES.has(value as FolderSortMode)) {
    return value as FolderSortMode;
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (obj.sort_by === 'title') {
      return obj.sort_dir === 'desc' ? 'title_desc' : 'title_asc';
    }
    if (typeof obj.mode === 'string' && VALID_MODES.has(obj.mode as FolderSortMode)) {
      return obj.mode as FolderSortMode;
    }
  }
  return 'default';
}

export function parseFolderSortPreferences(rawValue: unknown): FolderSortPreferencesMap {
  if (!rawValue) return {};
  try {
    const parsed =
      typeof rawValue === 'string' ? JSON.parse(rawValue) : (rawValue as Record<string, unknown>);
    if (!parsed || typeof parsed !== 'object') return {};
    const out: FolderSortPreferencesMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (!k) continue;
      const mode = normalizeFolderSortMode(v);
      if (mode !== 'default') {
        out[k] = mode;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function resolveFolderSortMode(
  prefs: FolderSortPreferencesMap,
  folder?: { id?: string | null; slug?: string | null; name?: string | null } | null
): FolderSortMode {
  if (!folder) return 'default';
  const candidates = [
    folder.id ? String(folder.id) : '',
    folder.slug ? String(folder.slug) : '',
    folder.slug ? String(folder.slug).toLowerCase() : '',
    folder.name ? String(folder.name).toLowerCase() : '',
  ].filter(Boolean);

  for (const key of candidates) {
    if (prefs[key]) {
      return normalizeFolderSortMode(prefs[key]);
    }
  }
  return 'default';
}

/**
 * Mengurutkan daftar brosur/notulensi secara natural (angka & alfabet rapi) sesuai mode pilihan admin.
 */
export function sortBrosursByFolderMode<
  T extends { judul?: string | null; tahun?: number | string | null }
>(items: T[], mode: FolderSortMode): T[] {
  const copy = [...items];
  const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' });
  const parseYearNum = (val: number | string | null | undefined): number => {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const parsed = parseInt(String(val || '').trim(), 10);
    return Number.isFinite(parsed) ? parsed : 0;
  };

  copy.sort((a, b) => {
    const titleA = (a.judul || '').trim();
    const titleB = (b.judul || '').trim();
    const yearA = parseYearNum(a.tahun);
    const yearB = parseYearNum(b.tahun);

    if (mode === 'title_asc') {
      const cmp = collator.compare(titleA, titleB);
      if (cmp !== 0) return cmp;
      return yearB - yearA;
    }

    if (mode === 'title_desc') {
      const cmp = collator.compare(titleB, titleA);
      if (cmp !== 0) return cmp;
      return yearB - yearA;
    }

    // Default: Tahun terbaru dahulu (Descending), lalu edisi/judul terbaru di atas (Descending)
    if (yearB !== yearA) return yearB - yearA;
    return collator.compare(titleB, titleA);
  });

  return copy;
}

export function getFolderSortLabel(mode: FolderSortMode): string {
  if (mode === 'title_asc') return 'Judul A → Z (Ascending)';
  if (mode === 'title_desc') return 'Judul Z → A (Descending)';
  return 'Default (Tahun Terbaru)';
}
