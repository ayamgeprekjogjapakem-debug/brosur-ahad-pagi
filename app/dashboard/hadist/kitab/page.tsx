'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Search,
  ShieldCheck,
  ListOrdered,
  Loader2,
  Book,
  RefreshCw,
  BookOpenCheck,
  AlertTriangle,
  Sparkles,
} from 'lucide-react';

interface KitabRow {
  slug: string;
  nama: string;
  title: string;
  desc: string;
  rank: number;
  isKutubutTisah: boolean;
  isQuran: boolean;
  count: number;
  brosurCount: number;
}

export default function ListKitabPage() {
  const [kitabRows, setKitabRows] = useState<KitabRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterType, setFilterType] = useState<
    'all' | 'quran' | 'tisah' | 'tambahan' | 'has_data' | 'tidak_dikenal'
  >('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filterType, itemsPerPage]);

  const fetchStats = async (fresh = false) => {
    try {
      setLoading(true);
      const res = await fetch(`/api/hadist/kitab${fresh ? '?fresh=1' : ''}`);
      const data = await res.json();
      if (res.ok && Array.isArray(data.kitabs)) {
        setKitabRows(data.kitabs);
      }
    } catch (e) {
      console.error('Error loading kitab list:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats(false);
  }, []);

  const totalHadits = useMemo(
    () => kitabRows.filter((r) => !r.isQuran).reduce((s, r) => s + r.count, 0),
    [kitabRows]
  );
  const quranRow = useMemo(() => kitabRows.find((r) => r.isQuran), [kitabRows]);
  const unknownRow = useMemo(
    () => kitabRows.find((r) => r.slug === 'tidak-dikenal'),
    [kitabRows]
  );
  const kitabWithDataCount = useMemo(
    () => kitabRows.filter((r) => r.count > 0 || r.isQuran).length,
    [kitabRows]
  );

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return kitabRows
      .filter((r) => {
        if (filterType === 'quran' && !r.isQuran) return false;
        if (filterType === 'tisah' && !r.isKutubutTisah) return false;
        if (filterType === 'tambahan' && (r.isKutubutTisah || r.isQuran || r.slug === 'tidak-dikenal'))
          return false;
        if (filterType === 'tidak_dikenal' && r.slug !== 'tidak-dikenal') return false;
        if (filterType === 'has_data' && r.count === 0 && !r.isQuran) return false;
        if (!q) return true;
        return (
          r.nama.toLowerCase().includes(q) ||
          r.title.toLowerCase().includes(q) ||
          r.desc.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.slug === 'tidak-dikenal' && b.slug !== 'tidak-dikenal') return -1;
        if (b.slug === 'tidak-dikenal' && a.slug !== 'tidak-dikenal') return 1;
        return 0;
      });
  }, [kitabRows, searchQuery, filterType]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginatedRows = filteredRows.slice(startIndex, startIndex + itemsPerPage);

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap');
        .font-jakarta { font-family: 'Plus Jakarta Sans', sans-serif; }
      `,
        }}
      />

      <div className="p-4 sm:p-6 space-y-5 font-jakarta text-slate-800 bg-slate-50/70 min-h-full">
        {/* Header + Statistik */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <div className="inline-flex items-center gap-1.5 text-emerald-600 text-xs font-bold">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Master Kitab Rujukan &amp; Al-Qur&apos;an</span>
                </div>
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  Total {loading ? '—' : kitabRows.length} Sumber Kitab Rujukan
                </span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
                Koleksi Al-Qur&apos;an &amp; Kitab Hadits
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Kategori Al-Qur&apos;an tampil default paling atas dengan teks 114 surah lengkap &amp; catatan brosur, diikuti Kutubut Tis&apos;ah serta Reverse Re-Generate DeepSeek ke brosur asal.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <Link
                href="/dashboard/hadist/kitab/tidak-dikenal"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-100 rounded-xl transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Audit Tidak Dikenal ({loading ? '—' : unknownRow?.count ?? 0})
              </Link>
              <button
                type="button"
                onClick={() => fetchStats(true)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-slate-600 bg-slate-50 border border-slate-200 hover:bg-slate-100 rounded-xl transition cursor-pointer w-fit"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => setFilterType('quran')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                filterType === 'quran'
                  ? 'bg-emerald-700 text-white border-emerald-700'
                  : 'bg-gradient-to-br from-emerald-50 to-teal-50/70 border-emerald-200 hover:border-emerald-300'
              }`}
            >
              <p
                className={`text-[11px] font-bold uppercase ${
                  filterType === 'quran' ? 'text-emerald-100' : 'text-emerald-700'
                }`}
              >
                Al-Qur&apos;an (#1 Default)
              </p>
              <p
                className={`text-2xl font-black mt-0.5 ${
                  filterType === 'quran' ? 'text-white' : 'text-emerald-900'
                }`}
              >
                {loading ? '—' : quranRow?.count ?? 0}
              </p>
              <p
                className={`text-[10px] mt-0.5 ${
                  filterType === 'quran' ? 'text-emerald-100' : 'text-emerald-700/80'
                }`}
              >
                114 Surah • {quranRow?.brosurCount ?? 0} brosur merujuk
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFilterType('tisah')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                filterType === 'tisah'
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50/70 border-slate-200/80 hover:bg-slate-100/70'
              }`}
            >
              <p
                className={`text-[11px] font-bold uppercase ${
                  filterType === 'tisah' ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                Kutubut Tis&apos;ah
              </p>
              <p className="text-2xl font-black mt-0.5">9 Kitab</p>
              <p className={`text-[10px] mt-0.5 ${filterType === 'tisah' ? 'text-slate-300' : 'text-slate-400'}`}>
                Bukhari s/d Darimi
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFilterType('has_data')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                filterType === 'has_data'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-blue-50/60 border-blue-200/70 hover:bg-blue-100/60'
              }`}
            >
              <p
                className={`text-[11px] font-bold uppercase ${
                  filterType === 'has_data' ? 'text-blue-100' : 'text-blue-700'
                }`}
              >
                Total Hadits / Kitab Terisi
              </p>
              <p
                className={`text-2xl font-black mt-0.5 ${
                  filterType === 'has_data' ? 'text-white' : 'text-blue-900'
                }`}
              >
                {loading ? '—' : totalHadits}
              </p>
              <p
                className={`text-[10px] mt-0.5 ${
                  filterType === 'has_data' ? 'text-blue-100' : 'text-blue-700/80'
                }`}
              >
                {loading ? '—' : kitabWithDataCount} kategori aktif
              </p>
            </button>

            <button
              type="button"
              onClick={() => setFilterType('tidak_dikenal')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${
                filterType === 'tidak_dikenal'
                  ? 'bg-rose-600 text-white border-rose-600'
                  : 'bg-rose-50/60 border-rose-200/70 hover:bg-rose-100/60'
              }`}
            >
              <p
                className={`text-[11px] font-bold uppercase ${
                  filterType === 'tidak_dikenal' ? 'text-rose-100' : 'text-rose-700'
                }`}
              >
                Tidak Dikenal
              </p>
              <p
                className={`text-2xl font-black mt-0.5 ${
                  filterType === 'tidak_dikenal' ? 'text-white' : 'text-rose-900'
                }`}
              >
                {loading ? '—' : unknownRow?.count ?? 0}
              </p>
              <p
                className={`text-[10px] mt-0.5 ${
                  filterType === 'tidak_dikenal' ? 'text-rose-100' : 'text-rose-700/80'
                }`}
              >
                Siap Reverse DeepSeek
              </p>
            </button>
          </div>
        </div>

        {/* Tabel Semua Kitab */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              <div className="relative flex-1 min-w-[200px] max-w-sm">
                <input
                  type="text"
                  placeholder="Cari Al-Qur'an, nama kitab, atau imam..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              </div>

              <select
                value={filterType}
                onChange={(e) => setFilterType(e.target.value as any)}
                className="text-xs bg-white border border-slate-200 rounded-lg px-2.5 py-2 font-semibold text-slate-700 focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
              >
                <option value="all">Semua ({kitabRows.length})</option>
                <option value="quran">Al-Qur&apos;an (Default #1)</option>
                <option value="has_data">Yang Terisi ({kitabWithDataCount})</option>
                <option value="tisah">Kutubut Tis&apos;ah (9)</option>
                <option value="tambahan">Kitab Tambahan</option>
                <option value="tidak_dikenal">Sumber Tidak Dikenal</option>
              </select>
            </div>

            <div className="flex items-center gap-2 text-xs text-slate-500 font-semibold">
              <ListOrdered className="w-4 h-4 text-slate-400" />
              <span>{filteredRows.length} kategori ditampilkan</span>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                  <th className="py-3.5 px-5 w-20 text-center">Urutan</th>
                  <th className="py-3.5 px-5 w-72">Sumber / Nama Kitab</th>
                  <th className="py-3.5 px-5">Kategori &amp; Deskripsi</th>
                  <th className="py-3.5 px-5 w-40 text-center">Tersimpan</th>
                  <th className="py-3.5 px-5 w-44 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-slate-600">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="py-14 text-center text-slate-400 font-medium">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                      Memuat ringkasan Al-Qur&apos;an &amp; Kitab...
                    </td>
                  </tr>
                ) : paginatedRows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-14 text-center text-slate-400">
                      Tidak ada kitab yang cocok dengan pencarian.
                    </td>
                  </tr>
                ) : (
                  paginatedRows.map((kitab, index) => {
                    const isUnknown = kitab.slug === 'tidak-dikenal';
                    const isQuran = kitab.isQuran;
                    return (
                      <tr
                        key={kitab.slug}
                        className={`transition-colors ${
                          isQuran
                            ? 'bg-emerald-50/45 hover:bg-emerald-50/80'
                            : isUnknown
                              ? 'bg-rose-50/25 hover:bg-rose-50/50'
                              : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-3.5 px-5 align-middle text-center">
                          <div
                            className={`inline-flex items-center justify-center w-9 h-9 rounded-xl border font-bold text-xs ${
                              isQuran
                                ? 'bg-emerald-600 border-emerald-700 text-white shadow-xs'
                                : kitab.isKutubutTisah
                                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                  : isUnknown
                                    ? 'bg-rose-50 border-rose-200 text-rose-700'
                                    : 'bg-slate-100 border-slate-200 text-slate-600'
                            }`}
                          >
                            {isQuran ? '★' : `#${startIndex + index + 1}`}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 align-middle">
                          <div className="flex items-center gap-3">
                            <div
                              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                                isQuran
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : kitab.isKutubutTisah
                                    ? 'bg-emerald-50 text-emerald-600'
                                    : isUnknown
                                      ? 'bg-rose-100 text-rose-600'
                                      : 'bg-slate-100 text-slate-500'
                              }`}
                            >
                              {isQuran ? (
                                <BookOpenCheck className="w-4 h-4" />
                              ) : isUnknown ? (
                                <AlertTriangle className="w-4 h-4" />
                              ) : kitab.isKutubutTisah ? (
                                <ShieldCheck className="w-4 h-4" />
                              ) : (
                                <Book className="w-4 h-4" />
                              )}
                            </div>
                            <div>
                              <div className="font-bold text-slate-900 text-sm">
                                {isQuran
                                  ? "Al-Qur'anul Karim"
                                  : isUnknown
                                    ? kitab.nama
                                    : `HR. ${kitab.nama}`}
                              </div>
                              <span className="text-[11px] text-slate-500">{kitab.title}</span>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-5 align-middle">
                          <div className="flex flex-col gap-1 items-start">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                isQuran
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : kitab.isKutubutTisah
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : isUnknown
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {isQuran
                                ? 'Kategori Utama (114 Surah + Note Brosur)'
                                : kitab.isKutubutTisah
                                  ? "Kutubut Tis'ah"
                                  : isUnknown
                                    ? 'Perlu Audit / Reverse DeepSeek'
                                    : 'Kitab Tambahan'}
                            </span>
                            <p className="text-slate-600">{kitab.desc}</p>
                          </div>
                        </td>
                        <td className="py-3.5 px-5 align-middle text-center">
                          <div className="flex flex-col items-center gap-1">
                            <span
                              className={`inline-flex items-center justify-center px-2.5 py-1 rounded-full text-xs font-extrabold border ${
                                isQuran
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : kitab.count > 0
                                    ? 'bg-blue-50 text-blue-700 border-blue-200'
                                    : 'bg-slate-50 text-slate-400 border-slate-200'
                              }`}
                            >
                              {isQuran ? `${kitab.count} rujukan ayat` : `${kitab.count} hadits`}
                            </span>
                            <span className="text-[10px] text-slate-400">
                              {kitab.brosurCount} brosur terkait
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-right align-middle">
                          <div className="flex items-center justify-end gap-1.5">
                            <Link
                              href={`/dashboard/hadist/kitab/${encodeURIComponent(kitab.slug)}`}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 font-bold rounded-lg transition shadow-2xs border ${
                                isQuran
                                  ? 'bg-emerald-600 text-white border-emerald-700 hover:bg-emerald-700'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'
                              }`}
                            >
                              {isQuran ? 'Buka Mushaf & Brosur' : 'Detail & Reverse'}
                              <ChevronRight className="w-3.5 h-3.5" />
                            </Link>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="px-5 py-3.5 bg-slate-50/70 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
            <div className="flex items-center gap-3">
              <span>
                Menampilkan{' '}
                <strong className="text-slate-700">
                  {filteredRows.length === 0 ? 0 : startIndex + 1}–
                  {Math.min(startIndex + itemsPerPage, filteredRows.length)}
                </strong>{' '}
                dari <strong className="text-slate-700">{filteredRows.length}</strong> kategori
              </span>
              <select
                value={itemsPerPage}
                onChange={(e) => setItemsPerPage(Number(e.target.value))}
                className="bg-white border border-slate-200 rounded-md px-2 py-1 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <option value={10}>10 / hal</option>
                <option value={15}>15 / hal</option>
                <option value={25}>25 / hal</option>
                <option value={50}>50 / hal</option>
              </select>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={safePage === 1}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <span className="px-3 py-1.5 font-bold text-slate-700 bg-white border border-slate-200 rounded-lg">
                {safePage} / {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
