'use client';

import React, { useEffect, useState, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Calendar,
  ChevronLeft,
  ChevronRight,
  FileText,
  Filter,
  Loader2,
  Menu,
  Search,
  Tags,
} from 'lucide-react';
import MainSidebar from '@/app/components/MainSidebar';
import HeaderUserDropdown from '@/app/components/HeaderUserDropdown';
import { buildBrosurPublicHref, getTemaStyle, slugifyTema } from '@/utils/temaSlugHelper';
import { resolveKitabFromRawi } from '@/utils/kitabCatalog';

const ITEMS_PER_PAGE = 25;

export default function BapTemaDetailPage() {
  const params = useParams();
  const slug = decodeURIComponent(String(params?.slug || '')).toLowerCase();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [tema, setTema] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);

  const [subTab, setSubTab] = useState<'dalil' | 'brosur'>('dalil');
  const [search, setSearch] = useState('');
  const [kitabFilter, setKitabFilter] = useState('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    let active = true;
    const loadTemaDetail = async () => {
      setLoading(true);
      setError(null);
      try {
        const kelRes = await fetch('/api/hadist/kelompok');
        const kelJson = await kelRes.json();
        const list: any[] = Array.isArray(kelJson?.kelompok) ? kelJson.kelompok : [];
        const matched = list.find(
          (k) =>
            slugifyTema(k.nama_kelompok) === slug ||
            String(k.id || '').toLowerCase() === slug
        );

        if (!matched) {
          throw new Error(`Tema "${slug}" tidak ditemukan.`);
        }

        const itemsRes = await fetch(
          `/api/hadist/items?kelompok_id=${encodeURIComponent(matched.id)}&compact=1`
        );
        const itemsJson = await itemsRes.json();
        const rawItems: any[] = Array.isArray(itemsJson?.items) ? itemsJson.items : [];

        const enriched = rawItems.map((it) => {
          const resolved = resolveKitabFromRawi(
            it.rawi_kitab,
            it.sumber_jenis,
            it.perawi_sumber,
            it.nama_surat
          );
          return {
            ...it,
            _kitabSlug: resolved.slug,
            _kitabNama: resolved.nama,
          };
        });

        if (active) {
          setTema(matched);
          setItems(enriched);
        }
      } catch (err: any) {
        if (active) setError(err?.message || 'Gagal memuat detail tema');
      } finally {
        if (active) setLoading(false);
      }
    };

    if (slug) loadTemaDetail();
    return () => {
      active = false;
    };
  }, [slug]);

  // Daftar kitab unik di dalam tema ini untuk dropdown filter
  const availableKitabs = useMemo(() => {
    const map = new Map<string, { slug: string; nama: string; count: number }>();
    for (const it of items) {
      const kSlug = it._kitabSlug || 'tidak-dikenal';
      const kNama = it._kitabNama || 'Lainnya';
      const cur = map.get(kSlug);
      if (cur) cur.count++;
      else map.set(kSlug, { slug: kSlug, nama: kNama, count: 1 });
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [items]);

  // Brosur unik terhubung dalam tema ini
  const relatedBrosurs = useMemo(() => {
    const map = new Map<string, { id: string; judul: string; tahun?: number; slug?: string; count: number }>();
    for (const it of items) {
      const b = it.brosur;
      if (!b || !b.id) continue;
      const cur = map.get(b.id);
      if (cur) cur.count++;
      else {
        map.set(b.id, {
          id: b.id,
          judul: b.judul || 'Brosur Ahad Pagi',
          tahun: b.tahun,
          slug: b.slug,
          count: 1,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => (b.tahun || 0) - (a.tahun || 0) || b.count - a.count
    );
  }, [items]);

  const qLower = search.trim().toLowerCase();

  const filteredDalils = useMemo(() => {
    return items.filter((it) => {
      if (kitabFilter !== 'all' && it._kitabSlug !== kitabFilter) return false;
      if (!qLower) return true;
      return (
        (it.kutipan_arab || '').toLowerCase().includes(qLower) ||
        (it.terjemahan || '').toLowerCase().includes(qLower) ||
        (it.perawi_sumber || '').toLowerCase().includes(qLower) ||
        (it.rawi_kitab || '').toLowerCase().includes(qLower) ||
        (it.brosur?.judul || '').toLowerCase().includes(qLower)
      );
    });
  }, [items, kitabFilter, qLower]);

  const filteredBrosurs = useMemo(() => {
    if (!qLower) return relatedBrosurs;
    return relatedBrosurs.filter(
      (b) =>
        b.judul.toLowerCase().includes(qLower) ||
        String(b.tahun || '').includes(qLower)
    );
  }, [relatedBrosurs, qLower]);

  useEffect(() => {
    setPage(1);
  }, [search, kitabFilter, subTab]);

  const totalPages = Math.max(1, Math.ceil(filteredDalils.length / ITEMS_PER_PAGE));
  const pagedDalils = filteredDalils.slice(
    (page - 1) * ITEMS_PER_PAGE,
    page * ITEMS_PER_PAGE
  );

  const style = getTemaStyle(tema?.warna_badge);

  return (
    <div className="flex h-screen bg-[#fafaf9] font-sans selection:bg-emerald-200 overflow-hidden">
      <MainSidebar />

      <main className="flex-1 flex flex-col min-w-0 bg-white">
        {/* Header Bar */}
        <header className="h-16 border-b border-slate-100 flex items-center justify-between px-4 bg-white shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => window.dispatchEvent(new Event('toggle-main-sidebar'))}
              className="w-10 h-10 border border-slate-200 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition cursor-pointer shrink-0"
              title="Toggle Sidebar"
            >
              <Menu size={18} />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <Link href="/bap?tab=tema" className="text-slate-400 hover:text-slate-600 transition shrink-0">
                Brosur
              </Link>
              <span className="text-slate-300">/</span>
              <Link href="/bap?tab=tema" className="text-slate-400 hover:text-slate-600 transition hidden sm:inline shrink-0">
                Tema
              </Link>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="text-emerald-700 font-semibold truncate">
                {tema?.nama_kelompok || slug}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <HeaderUserDropdown />
          </div>
        </header>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 custom-scrollbar">
          <div className="max-w-5xl mx-auto space-y-6 pb-20">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <Link
                href="/bap?tab=tema"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 bg-slate-50 hover:bg-emerald-50 px-3.5 py-2 rounded-xl border border-slate-200/80 transition"
              >
                <ArrowLeft size={14} />
                <span>Kembali ke Daftar Tema</span>
              </Link>
              <span className="text-[11px] font-mono text-slate-400">
                /bap/tema/{slug}
              </span>
            </div>

            {loading ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 className="animate-spin text-emerald-600" size={30} />
                <span className="text-xs font-medium">Memuat dalil dan brosur tema...</span>
              </div>
            ) : error ? (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center text-rose-700 text-sm">
                {error}
              </div>
            ) : (
              <>
                {/* Banner Tema */}
                <div className={`bg-gradient-to-br ${style.accent} border border-slate-200/80 rounded-3xl p-6 sm:p-8`}>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${style.bg} ${style.text} ${style.border}`}>
                        <Tags size={24} />
                      </div>
                      <div>
                        <span className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${style.bg} ${style.text} ${style.border}`}>
                          Tema Pembahasan Dalil
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5">
                          {tema?.nama_kelompok}
                        </h1>
                        {tema?.deskripsi && (
                          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl leading-relaxed">
                            {tema.deskripsi}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <span className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800">
                        {items.length} Dalil
                      </span>
                      <span className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-emerald-700">
                        {relatedBrosurs.length} Brosur
                      </span>
                    </div>
                  </div>
                </div>

                {/* Sub-Tab: Dalil & Ayat vs Brosur Terkait */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-2xl border border-slate-200/70 w-fit">
                    <button
                      type="button"
                      onClick={() => setSubTab('dalil')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        subTab === 'dalil'
                          ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <BookMarked size={14} />
                      <span>Dalil &amp; Ayat ({filteredDalils.length})</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSubTab('brosur')}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer ${
                        subTab === 'brosur'
                          ? 'bg-white text-emerald-800 shadow-2xs font-bold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <FileText size={14} />
                      <span>Brosur Terkait ({filteredBrosurs.length})</span>
                    </button>
                  </div>
                </div>

                {/* Search & Kitab Filter */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={
                        subTab === 'dalil'
                          ? 'Cari teks Arab, terjemahan, kitab, atau brosur...'
                          : 'Cari judul brosur atau tahun...'
                      }
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  {subTab === 'dalil' && availableKitabs.length > 1 && (
                    <div className="flex items-center gap-2">
                      <Filter size={14} className="text-slate-400 shrink-0" />
                      <select
                        value={kitabFilter}
                        onChange={(e) => setKitabFilter(e.target.value)}
                        className="px-3.5 py-2.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                      >
                        <option value="all">Semua Kitab ({items.length})</option>
                        {availableKitabs.map((k) => (
                          <option key={k.slug} value={k.slug}>
                            {k.nama} ({k.count})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Konten Sub-Tab */}
                {subTab === 'dalil' ? (
                  <>
                    {pagedDalils.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                        Tidak ada dalil yang cocok dengan filter saat ini.
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {pagedDalils.map((item, idx) => (
                          <div
                            key={item.id || idx}
                            className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 hover:border-emerald-200 transition"
                          >
                            <div className="flex items-center justify-between flex-wrap gap-2">
                              <Link
                                href={`/bap/kitab/${item._kitabSlug}`}
                                className="inline-flex items-center gap-1.5 text-[11px] font-bold px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/70 hover:bg-emerald-100 transition"
                              >
                                <BookMarked size={11} />
                                {item._kitabNama}
                              </Link>

                              <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-slate-500 font-medium">
                                {item.no_hadist && <span>No. {item.no_hadist}</span>}
                                {item.rawi_teratas && <span>• {item.rawi_teratas}</span>}
                              </div>
                            </div>

                            {item.kutipan_arab && (
                              <p
                                dir="rtl"
                                className="text-right text-lg sm:text-xl leading-loose text-slate-900 font-serif"
                              >
                                {item.kutipan_arab}
                              </p>
                            )}

                            {item.terjemahan && (
                              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                                {item.terjemahan}
                              </p>
                            )}

                            {item.perawi_sumber && (
                              <p className="text-[11px] text-slate-500 font-medium">
                                Sumber: {item.perawi_sumber}
                              </p>
                            )}

                            {item.brosur && (
                              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                                <Link
                                  href={buildBrosurPublicHref(item.brosur)}
                                  className="inline-flex items-center gap-2 text-xs font-bold text-emerald-700 hover:text-emerald-900 hover:underline min-w-0"
                                >
                                  <BookOpen size={13} className="shrink-0" />
                                  <span className="truncate">
                                    {item.brosur.judul}
                                    {item.brosur.tahun ? ` (${item.brosur.tahun})` : ''}
                                  </span>
                                </Link>
                                <ChevronRight size={14} className="text-emerald-700 shrink-0" />
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {totalPages > 1 && (
                      <div className="flex items-center justify-between pt-2">
                        <button
                          type="button"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                        >
                          <ChevronLeft size={14} /> Sebelumnya
                        </button>
                        <span className="text-xs text-slate-500 font-medium">
                          Halaman {page} / {totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={page >= totalPages}
                          onClick={() => setPage((p) => p + 1)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                        >
                          Berikutnya <ChevronRight size={14} />
                        </button>
                      </div>
                    )}
                  </>
                ) : filteredBrosurs.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                    Tidak ada brosur terkait tema ini.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredBrosurs.map((b) => (
                      <Link
                        key={b.id}
                        href={buildBrosurPublicHref(b)}
                        className="group bg-white border border-slate-200 rounded-2xl p-5 hover:border-emerald-300 hover:shadow-md transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2 mb-3">
                            <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full flex items-center gap-1">
                              <Calendar size={11} />
                              {b.tahun ? `Tahun ${b.tahun}` : 'Arsip'}
                            </span>
                            <span className="text-[11px] font-bold text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
                              {b.count} Dalil
                            </span>
                          </div>
                          <h3 className="font-bold text-slate-800 text-[15px] group-hover:text-emerald-700 leading-snug line-clamp-2 transition-colors">
                            {b.judul}
                          </h3>
                        </div>

                        <div className="pt-3.5 mt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 group-hover:text-emerald-600 transition-colors">
                          <span className="flex items-center gap-1.5">
                            <BookOpen size={13} />
                            Baca Brosur
                          </span>
                          <ChevronRight size={14} />
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
