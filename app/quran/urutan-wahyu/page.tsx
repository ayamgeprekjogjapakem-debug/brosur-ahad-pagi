'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ArrowUpDown, Loader2, Search, X } from 'lucide-react';
import HeaderUserDropdown from '@/app/components/HeaderUserDropdown';
import { fuzzyScoreText } from '@/utils/fuzzySearch';

// Urutan standar turunnya wahyu 1–114 (Makkah & Madinah)
const REVELATION_ORDER_SURAH_IDS: number[] = [
  96, 68, 73, 74, 1, 111, 81, 87, 92, 89, 93, 94, 103, 100, 108, 102, 107, 109, 105,
  113, 114, 112, 53, 80, 97, 91, 85, 95, 106, 101, 75, 104, 77, 50, 90, 86, 54, 38,
  7, 72, 36, 25, 35, 19, 20, 56, 26, 27, 28, 17, 10, 11, 12, 15, 6, 37, 31, 34, 39,
  40, 41, 42, 43, 44, 45, 46, 51, 88, 18, 16, 71, 14, 21, 23, 32, 52, 67, 69, 70,
  78, 79, 82, 84, 30, 29, 83, 2, 8, 3, 33, 60, 4, 99, 57, 47, 13, 55, 76, 65, 98,
  59, 24, 22, 63, 58, 49, 66, 64, 61, 62, 48, 5, 9, 110,
];

export default function UrutanWahyuPage() {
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

  const orderedEntries = useMemo(() => {
    const entries = REVELATION_ORDER_SURAH_IDS.map((sid, idx) => ({
      wahyuOrder: idx + 1,
      surahId: sid,
      surah: surahMap.get(sid) || null,
    }));

    const q = search.trim();
    const filtered = q
      ? entries.filter(
          (e) =>
            fuzzyScoreText(q, [
              String(e.wahyuOrder),
              String(e.surahId),
              e.surah?.nama_latin,
              e.surah?.arti,
              e.surah?.tempat_turun,
            ]) > 0
        )
      : entries;

    return sortOrder === 'asc' ? filtered : [...filtered].reverse();
  }, [surahMap, search, sortOrder]);

  return (
    <div className="min-h-screen bg-[#f2f6fa] font-sans text-slate-800 selection:bg-emerald-200 flex flex-col">
      <header className="h-14 px-4 sm:px-8 flex items-center justify-between bg-white border-b border-slate-200/70 sticky top-0 z-20">
        <Link
          href="/"
          className="flex items-center gap-2.5 group"
          title="Kembali ke Pustaka Utama (/)"
        >
          <div className="relative w-8 h-8 rounded-xl overflow-hidden border border-slate-200/80 bg-white p-1 shrink-0 group-hover:border-emerald-300 transition">
            <Image
              src="/images/logo_pustaka.png"
              alt="Pustaka MTA"
              fill
              sizes="32px"
              className="object-contain"
            />
          </div>
          <span className="text-base font-bold tracking-tight text-slate-900 group-hover:text-emerald-700 transition">
            Pustaka MTA
          </span>
        </Link>
        <HeaderUserDropdown />
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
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
            <Link
              href="/quran/juz"
              className="pb-2.5 border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition"
            >
              Juz
            </Link>
            <button
              type="button"
              className="pb-2.5 border-b-2 border-slate-900 text-slate-900 cursor-pointer"
            >
              Urutan Wahyu
            </button>
          </div>

          <div className="flex items-center gap-3 pb-2 flex-wrap">
            <div className="relative">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari surah (fuzzy)..."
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
            <span className="text-xs font-medium">Memuat 114 Surah Urutan Wahyu...</span>
          </div>
        ) : orderedEntries.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
            Surah tidak ditemukan untuk kata kunci &quot;{search}&quot;.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {orderedEntries.map((entry) => {
              const s = entry.surah;
              const refCount = s?.brosur_ref_count || 0;
              return (
                <Link
                  key={entry.surahId}
                  href={`/quran?surah=${entry.surahId}`}
                  className="group bg-white border border-slate-200/80 hover:border-emerald-300 rounded-xl px-4 py-3.5 transition-all shadow-2xs hover:shadow-sm flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-emerald-50 flex items-center justify-center rotate-45 shrink-0 transition-colors">
                      <span className="-rotate-45 text-xs font-bold text-slate-700 group-hover:text-emerald-700">
                        {entry.wahyuOrder}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 truncate transition-colors">
                        {s?.nama_latin || `Surah ${entry.surahId}`}
                      </p>
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">
                        QS. {entry.surahId} • {s?.arti || ''}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0 flex flex-col items-end">
                    {s?.nama_arab && (
                      <span className="font-serif text-lg text-slate-700 leading-tight">
                        {s.nama_arab}
                      </span>
                    )}
                    <div className="flex items-center gap-1.5 mt-0.5">
                      {refCount > 0 && (
                        <span className="text-[10px] font-semibold px-1.5 py-0.2 rounded bg-amber-50 text-amber-700 border border-amber-200/70">
                          {refCount} Note
                        </span>
                      )}
                      <span className="text-[11px] text-slate-400 font-medium">
                        {s?.jumlah_ayat || 0} Ayat
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
