import { revalidateTag } from 'next/cache';

export const HADIST_CACHE_TAGS = {
  stats: 'hadist-stats',
  kitabSummary: 'kitab-summary',
  kelompokSummary: 'kelompok-summary',
  rawiSummary: 'rawi-summary',
  quranMushaf: 'quran-mushaf',
} as const;

interface MemoryEntry<T> {
  value: T;
  expiresAt: number;
}

const memoryStore = new Map<string, MemoryEntry<any>>();
const inflightRequests = new Map<string, Promise<any>>();

/**
 * Cache in-memory ber-TTL dengan deduplikasi in-flight request (singleflight)
 * agar 100.000 pengguna tidak memicu stampede query ke Postgres saat cache kedaluwarsa.
 */
export async function getOrSetCachedValue<T>(
  key: string,
  ttlMs: number,
  loader: () => Promise<T>,
  forceFresh = false
): Promise<T> {
  const now = Date.now();
  if (!forceFresh) {
    const existing = memoryStore.get(key);
    if (existing && existing.expiresAt > now) {
      return existing.value as T;
    }
    const inflight = inflightRequests.get(key);
    if (inflight) {
      return inflight as Promise<T>;
    }
  }

  const p = loader()
    .then((val) => {
      memoryStore.set(key, { value: val, expiresAt: Date.now() + ttlMs });
      inflightRequests.delete(key);
      return val;
    })
    .catch((err) => {
      inflightRequests.delete(key);
      throw err;
    });

  inflightRequests.set(key, p);
  return p;
}

export function invalidateHadistCaches() {
  memoryStore.clear();
  for (const tag of Object.values(HADIST_CACHE_TAGS)) {
    try {
      (revalidateTag as any)(tag, 'max');
    } catch {
      try {
        (revalidateTag as any)(tag);
      } catch {}
    }
  }
}

export const PUBLIC_CACHE_HEADERS = {
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
};
