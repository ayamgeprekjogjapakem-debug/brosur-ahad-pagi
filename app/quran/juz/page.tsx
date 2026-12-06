'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, ArrowUpDown, Loader2, Search, X } from 'lucide-react';
import HeaderUserDropdown from '@/app/components/HeaderUserDropdown';
import { fuzzyScoreText } from '@/utils/fuzzySearch';

const JUZ_SURAH_RANGES: Array<{ juz: number; surahs: number[] }> = [
  { juz: 1, surahs: [1, 2] },
  { juz: 2, surahs: [2] },
  { juz: 3, surahs: [2, 3] },
  { juz: 4, surahs: [3, 4] },
  { juz: 5, surahs: [4] },
  { juz: 6, surahs: [4, 5] },
  { juz: 7, surahs: [5, 6] },
  { juz: 8, surahs: [6, 7] },
  { juz: 9, surahs: [7, 8] },
  { juz: 10, surahs: [8, 9] },
  { juz: 11, surahs: [9, 10, 11] },
  { juz: 12, surahs: [11, 12] },
  { juz: 13, surahs: [12, 13, 14] },
  { juz: 14, surahs: [15, 16] },
  { juz: 15, surahs: [17, 18] },
  { juz: 16, surahs: [18, 19, 20] },
  { juz: 17, surahs: [21, 22] },
  { juz: 18, surahs: [23, 24, 25] },
  { juz: 19, surahs: [25, 26, 27] },
  { juz: 20, surahs: [27, 28, 29] },
  { juz: 21, surahs: [29, 30, 31, 32, 33] },
  { juz: 22, surahs: [33, 34, 35, 36] },
  { juz: 23, surahs: [36, 37, 38, 39] },
  { juz: 24, surahs: [39, 40, 41] },
  { juz: 25, surahs: [41, 42, 43, 44, 45] },
  { juz: 26, surahs: [46, 47, 48, 49, 50, 51] },
  { juz: 27, surahs: [51, 52, 53, 54, 55, 56, 57] },
  { juz: 28, surahs: [58, 59, 60, 61, 62, 63, 64, 65, 66] },
  { juz: 29, surahs: [67, 68, 69, 70, 71, 72, 73, 74, 75, 76, 77] },
  { juz: 30, surahs: Array.from({ length: 37 }, (_, i) => 78 + i) },
];

export default function JuzPage() {
  const [surahs, setSurahs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch('/api/hadist/kitab/al-quran?surah_id=1&limit=10');
        const json = await res.json();
        if (active && json?.success && Array.isArray(json.surahs)) {
          setSurahs(json.surahs);
        }
      } catch (e) {
        console.error(e);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const surahMap = useMemo(() => {
    const m = new Map<number, any>();
    for (const s of surahs) m.set(Number(s.id), s);
    return m;
  }, [surahs]);

  const filteredJuzList = useMemo(() => {
    const q = search.trim();
    const ordered =
      sortOrder === 'asc'
        ? [...JUZ_SURAH_RANGES]
        : [...JUZ_SURAH_RANGES].reverse();

    if (!q) return ordered;

    return ordered.filter((entry) => {
      if (fuzzyScoreText(q, [`juz ${entry.juz}`, String(entry.juz)]) > 0) return true;
      return entry.surahs.some((sid) => {
        const s = surahMap.get(sid);
        if (!s) return false;
        return fuzzyScoreText(q, [s.nama_latin, s.arti, String(s.id)]) > 0;
      });
    });
  }, [search, sortOrder, surahMap]);

  return (
    <div className="min-h-screen bg-[#f2f6fa] font-sans text-slate-800 selection:bg-emerald-200 flex flex-col">
      <header className="h-14 px-4 sm:px-8 flex items-center justify-between bg-white/80 backdrop-blur-md border-b border-slate-200/70 sticky top-0 z-20">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-emerald-700 transition"
          >
            <ArrowLeft size={15} />
            <span>Pustaka Utama</span>
          </Link>
        </div>
        <HeaderUserDropdown />
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
        {/* Centered Title */}
        <div className="text-center">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-[0.22em] text-slate-800 uppercase">
            THE QURAN
          </h1>
        </div>

        {/* Tabs (Surah | Juz | Urutan Wahyu) & Sort Control */}
        <div className="border-b border-slate-200 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex items-center gap-6 text-sm font-semibold">
            <Link
              href="/quran"
              className="pb-2.5 border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition"
            >
              Surah
            </Link>
            <button
              type="button"
              className="pb-2.5 border-b-2 border-slate-900 text-slate-900 cursor-pointer"
            >
              Juz
            </button>
            <Link
              href="/quran/urutan-wahyu"
              className="pb-2.5 border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition"
            >
              Urutan Wahyu
            </Link>
          </div>

          <div className="flex items-center gap-3 pb-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari juz / surah..."
                className="pl-7 pr-6 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 w-44 sm:w-52"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSortOrder((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
              className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider uppercase text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              <span>SORT BY: {sortOrder === 'asc' ? 'ASCENDING' : 'DESCENDING'}</span>
              <ArrowUpDown size={13} />
            </button>
          </div>
        </div>

        {loading ? (
          <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="animate-spin text-emerald-600" size={28} />
            <span className="text-xs font-medium">Memuat 30 Juz...</span>
          </div>
        ) : filteredJuzList.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            Juz tidak ditemukan untuk pencarian &quot;{search}&quot;.
          </div>
        ) : (
          <div className="columns-1 md:columns-2 lg:columns-3 gap-4 space-y-4">
            {filteredJuzList.map((entry) => {
              const firstSurahId = entry.surahs[0] || 1;
              return (
                <div
                  key={entry.juz}
                  className="break-inside-avoid bg-white/75 border border-slate-200/80 rounded-2xl p-4 space-y-2.5 shadow-2xs"
                >
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-bold text-slate-800">
                      Juz {entry.juz}
                    </span>
                    <Link
                      href={`/quran?surah=${firstSurahId}`}
                      className="text-xs font-semibold text-slate-700 hover:text-emerald-700 underline underline-offset-4 transition"
                    >
                      Baca Juz
                    </Link>
                  </div>

                  <div className="space-y-2">
                    {entry.surahs.map((sid) => {
                      const s = surahMap.get(sid);
                      return (
                        <Link
                          key={`${entry.juz}-${sid}`}
                          href={`/quran?surah=${sid}`}
                          className="group bg-white border border-slate-200/80 hover:border-emerald-300 rounded-xl px-3.5 py-3 transition flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <span className="w-6 text-center text-xs font-bold text-slate-700 group-hover:text-emerald-700 shrink-0">
                              {sid}
                            </span>
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-slate-900 group-hover:text-emerald-700 truncate">
                                {s?.nama_latin || `Surah ${sid}`}
                              </p>
                              <p className="text-[11px] text-slate-400 truncate">
                                {s?.arti || ''}
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            {s?.nama_arab && (
                              <p className="font-serif text-base text-slate-700 leading-tight">
                                {s.nama_arab}
                              </p>
                            )}
                            <p className="text-[10px] text-slate-400 font-medium">
                              {s?.jumlah_ayat || 0} Ayat
                            </p>
                          </div>
                        </Link>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
