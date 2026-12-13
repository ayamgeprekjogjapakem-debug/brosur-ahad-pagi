'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
  Search,
  BookOpen,
  Menu,
  ScrollText,
  Loader2,
  Calendar,
  BookMarked,
  Tags,
  FolderArchive,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  FileText,
} from 'lucide-react';
import MainSidebar from '@/app/components/MainSidebar';
import HeaderUserDropdown from '@/app/components/HeaderUserDropdown';
import { createClient } from '@/utils/supabase/client';
import { buildBrosurPublicHref, getTemaStyle, slugifyTema } from '@/utils/temaSlugHelper';

type BapTab = 'tahun' | 'kitab' | 'tema';

interface KitabItem {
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

interface FolderItem {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  count?: number;
}

interface TemaItem {
  id: string;
  nama_kelompok: string;
  deskripsi?: string | null;
  warna_badge?: string | null;
  stats?: {
    totalHadist: number;
    totalBrosur: number;
  };
}

export default function BapPage() {
  const [activeTab, setActiveTab] = useState<BapTab>('tahun');
  const [search, setSearch] = useState('');
  const [savedItems, setSavedItems] = useState<any[]>([]);
  const supabase = useMemo(() => createClient(), []);

  // Tahun state
  const currentYear = new Date().getFullYear();
  const [years, setYears] = useState<number[]>(() => {
    const list: number[] = [];
    for (let y = currentYear + 1; y >= 1995; y--) {
      list.push(y);
    }
    return list;
  });
  const [yearCounts, setYearCounts] = useState<Record<number, number>>({});
  const [loadingYears, setLoadingYears] = useState(true);

  // Kitab state
  const [kitabs, setKitabs] = useState<KitabItem[]>([]);
  const [loadingKitabs, setLoadingKitabs] = useState(false);
  const [kitabsLoaded, setKitabsLoaded] = useState(false);
  const [kitabPage, setKitabPage] = useState(1);
  const KITAB_PER_PAGE = 9;

  // Tema state (Koleksi Tematik + Tema Dalil)
  const [folders, setFolders] = useState<FolderItem[]>([]);
  const [temas, setTemas] = useState<TemaItem[]>([]);
  const [loadingTema, setLoadingTema] = useState(false);
  const [temaLoaded, setTemaLoaded] = useState(false);

  // Baca ?tab=tahun|kitab|tema dari URL saat mount
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const t = params.get('tab');
      if (t === 'kitab' || t === 'tema' || t === 'tahun') {
        setActiveTab(t);
        if (t === 'kitab') {
          const p = Math.max(1, parseInt(params.get('page') || '1', 10) || 1);
          setKitabPage(p);
        }
      }
    } catch {}
  }, []);

  const handleSelectKitabPage = (nextPage: number) => {
    const safe = Math.max(1, nextPage);
    setKitabPage(safe);
    try {
      const url = new URL(window.location.href);
      if (safe <= 1) {
        url.searchParams.delete('page');
      } else {
        url.searchParams.set('page', String(safe));
      }
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

  const handleSelectTab = (tab: BapTab) => {
    setActiveTab(tab);
    setSearch('');
    setKitabPage(1);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('page');
      if (tab === 'tahun') {
        url.searchParams.delete('tab');
      } else {
        url.searchParams.set('tab', tab);
      }
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

  // Load saved items count
  useEffect(() => {
    const saved = localStorage.getItem('makkah_saved_dalil');
    if (saved) {
      try {
        setSavedItems(JSON.parse(saved));
      } catch {}
    }
  }, []);

  // Fetch daftar tahun dari tabel brosur & system_settings agar sinkron dengan admin
  useEffect(() => {
    const fetchYearsAndCounts = async () => {
      try {
        setLoadingYears(true);
        const allYears = new Set<number>();
        const counts: Record<number, number> = {};

        let from = 0;
        const step = 1000;
        let hasMore = true;

        while (hasMore) {
          const { data, error } = await supabase
            .from('brosur')
            .select('tahun')
            .not('tahun', 'is', null)
            .range(from, from + step - 1);

          if (error || !data || data.length === 0) {
            hasMore = false;
          } else {
            data.forEach((d: any) => {
              if (d.tahun) {
                const numYear = parseInt(String(d.tahun), 10);
                if (!isNaN(numYear)) {
                  allYears.add(numYear);
                  counts[numYear] = (counts[numYear] || 0) + 1;
                }
              }
            });
            if (data.length < step) {
              hasMore = false;
            } else {
              from += step;
            }
          }
        }

        try {
          const { data: customYearsSetting } = await supabase
            .from('system_settings')
            .select('value')
            .eq('key', 'custom_years')
            .single();

          if (customYearsSetting?.value) {
            const parsed = JSON.parse(customYearsSetting.value);
            if (Array.isArray(parsed)) {
              parsed.forEach((y: any) => {
                const num = parseInt(y, 10);
                if (!isNaN(num)) allYears.add(num);
              });
            }
          }
        } catch {}

        if (allYears.size === 0) {
          for (let y = currentYear; y >= 1995; y--) {
            allYears.add(y);
          }
        }

        const sorted = Array.from(allYears).sort((a, b) => b - a);
        setYears(sorted);
        setYearCounts(counts);
      } catch (err) {
        console.error('Error fetching years in /bap:', err);
      } finally {
        setLoadingYears(false);
      }
    };

    fetchYearsAndCounts();
  }, [supabase, currentYear]);

  // Fetch Kitab saat tab Kitab dibuka
  useEffect(() => {
    if (activeTab !== 'kitab' || kitabsLoaded) return;
    let active = true;
    const loadKitabs = async () => {
      setLoadingKitabs(true);
      try {
        const res = await fetch('/api/hadist/kitab');
        const json = await res.json();
        if (active && json?.success && Array.isArray(json.kitabs)) {
          setKitabs(json.kitabs);
          setKitabsLoaded(true);
        }
      } catch (e) {
        console.error('Gagal memuat daftar kitab:', e);
      } finally {
        if (active) setLoadingKitabs(false);
      }
    };
    loadKitabs();
    return () => {
      active = false;
    };
  }, [activeTab, kitabsLoaded]);

  // Fetch Koleksi Tematik & Tema Dalil saat tab Tema dibuka
  useEffect(() => {
    if (activeTab !== 'tema' || temaLoaded) return;
    let active = true;
    const loadTemaData = async () => {
      setLoadingTema(true);
      try {
        const [foldersRes, disabledRes, brosurFoldersRes, kelompokRes] = await Promise.all([
          supabase
            .from('folders')
            .select('id, name, slug, description')
            .order('name', { ascending: true }),
          supabase
            .from('system_settings')
            .select('value')
            .eq('key', 'disabled_folders')
            .maybeSingle(),
          supabase.from('brosur').select('folder_id').not('folder_id', 'is', null),
          fetch('/api/hadist/kelompok').then((r) => (r.ok ? r.json() : null)).catch(() => null),
        ]);

        let disabledList: string[] = [];
        if (disabledRes?.data?.value) {
          try {
            const parsed = JSON.parse(disabledRes.data.value);
            if (Array.isArray(parsed)) disabledList = parsed.map(String);
          } catch {}
        }

        const countMap: Record<string, number> = {};
        for (const row of brosurFoldersRes?.data || []) {
          if (row.folder_id) {
            countMap[row.folder_id] = (countMap[row.folder_id] || 0) + 1;
          }
        }

        const visibleFolders: FolderItem[] = (foldersRes?.data || [])
          .filter((f: any) => !disabledList.includes(f.slug) && !disabledList.includes(f.id))
          .map((f: any) => ({
            ...f,
            count: countMap[f.id] || 0,
          }));

        const kelompokList: TemaItem[] = Array.isArray(kelompokRes?.kelompok)
          ? [...kelompokRes.kelompok].sort(
              (a: TemaItem, b: TemaItem) =>
                (b.stats?.totalHadist || 0) - (a.stats?.totalHadist || 0)
            )
          : [];

        if (active) {
          setFolders(visibleFolders);
          setTemas(kelompokList);
          setTemaLoaded(true);
        }
      } catch (e) {
        console.error('Gagal memuat daftar tema:', e);
      } finally {
        if (active) setLoadingTema(false);
      }
    };
    loadTemaData();
    return () => {
      active = false;
    };
  }, [activeTab, temaLoaded, supabase]);

  // Search logic for brochure titles (Tahun tab)
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  useEffect(() => {
    if (activeTab !== 'tahun' || !search || search.length < 2) {
      setSearchResults([]);
      setIsSearching(false);
      return;
    }

    const fetchBrosur = async () => {
      setIsSearching(true);
      const { data, error } = await supabase
        .from('brosur')
        .select('id, judul, slug, tahun')
        .ilike('judul', `%${search}%`)
        .limit(20);

      if (!error && data) {
        setSearchResults(data);
      }
      setIsSearching(false);
    };

    const debounce = setTimeout(fetchBrosur, 300);
    return () => clearTimeout(debounce);
  }, [search, supabase, activeTab]);

  // Filtered lists per tab
  const filteredYears = years.filter((year) => year.toString().includes(search.trim()));

  const qLower = search.trim().toLowerCase();
  const quranKitab = useMemo(
    () => kitabs.find((k) => k.isQuran || k.slug === 'al-quran') || null,
    [kitabs]
  );
  const filteredHadistKitabs = useMemo(() => {
    const nonQuran = kitabs.filter((k) => !k.isQuran && k.slug !== 'al-quran');
    if (!qLower) return nonQuran;
    return nonQuran.filter(
      (k) =>
        k.nama.toLowerCase().includes(qLower) ||
        k.title.toLowerCase().includes(qLower) ||
        k.desc.toLowerCase().includes(qLower)
    );
  }, [kitabs, qLower]);

  const showQuranCard = useMemo(() => {
    if (!quranKitab) return false;
    if (!qLower) return true;
    return (
      quranKitab.nama.toLowerCase().includes(qLower) ||
      quranKitab.title.toLowerCase().includes(qLower) ||
      'quran al-quran surah ayat'.includes(qLower)
    );
  }, [quranKitab, qLower]);

  useEffect(() => {
    setKitabPage(1);
  }, [qLower]);

  const totalKitabPages = Math.max(1, Math.ceil(filteredHadistKitabs.length / KITAB_PER_PAGE));
  const safeKitabPage = Math.min(kitabPage, totalKitabPages);
  const paginatedHadistKitabs = useMemo(() => {
    const start = (safeKitabPage - 1) * KITAB_PER_PAGE;
    return filteredHadistKitabs.slice(start, start + KITAB_PER_PAGE);
  }, [filteredHadistKitabs, safeKitabPage]);

  const filteredFolders = useMemo(() => {
    if (!qLower) return folders;
    return folders.filter(
      (f) =>
        f.name.toLowerCase().includes(qLower) ||
        (f.description || '').toLowerCase().includes(qLower)
    );
  }, [folders, qLower]);

  const filteredTemas = useMemo(() => {
    if (!qLower) return temas;
    return temas.filter(
      (t) =>
        t.nama_kelompok.toLowerCase().includes(qLower) ||
        (t.deskripsi || '').toLowerCase().includes(qLower)
    );
  }, [temas, qLower]);

  const searchPlaceholder =
    activeTab === 'tahun'
      ? 'Cari tahun atau judul brosur...'
      : activeTab === 'kitab'
        ? 'Cari Al-Qur\'an atau kitab hadits (cth: Bukhari, Muslim)...'
        : 'Cari koleksi atau tema pembahasan dalil...';

  return (
    <div className="flex h-screen bg-[#fafaf9] font-sans selection:bg-emerald-200 overflow-hidden">
      <MainSidebar savedItemsCount={savedItems.length} />

      <main className="flex-1 flex flex-col min-w-0 bg-white">
        {/* Header */}
        <header className="h-16 border-b border-slate-100 flex items-center justify-between px-4 bg-white shrink-0">
          <div className="flex items-center gap-4">
            <button
              onClick={() => window.dispatchEvent(new Event('toggle-main-sidebar'))}
              className="w-10 h-10 border border-slate-200 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition cursor-pointer"
              title="Toggle Sidebar"
            >
              <Menu size={18} />
            </button>
            <div className="hidden md:flex items-center gap-3">
              <span className="text-sm font-semibold text-slate-300">/</span>
              <span className="text-sm font-semibold text-emerald-700 tracking-wide">
                Brosur Ahad Pagi
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <HeaderUserDropdown />
          </div>
        </header>

        {/* Scrollable area */}
        <div className="flex-1 overflow-y-auto p-4 md:p-6 custom-scrollbar">
          <div className="max-w-5xl mx-auto space-y-6 pb-20">
            {/* Hero Title */}
            <div className="flex flex-col items-center justify-center pt-4 pb-2">
              <div className="w-12 h-12 bg-emerald-100 rounded-2xl flex items-center justify-center text-emerald-600 mb-3 shadow-sm">
                <ScrollText size={24} />
              </div>
              <h1 className="text-2xl md:text-3xl font-extrabold text-slate-900 tracking-tight text-center">
                Arsip <span className="text-emerald-600">Brosur MTA</span>
              </h1>
              <p className="text-slate-500 mt-1.5 text-sm text-center max-w-lg">
                Jelajahi kajian Brosur Ahad Pagi berdasarkan Tahun terbit, Kitab rujukan (Al-Qur&apos;an &amp; Hadits), atau Tema pembahasan.
              </p>
            </div>

            {/* Segmented Tab Bar (Tahun | Kitab | Tema) — selaras dengan Flutter */}
            <div className="flex justify-center">
              <div className="inline-flex items-center gap-1 p-1.5 bg-slate-100/90 rounded-2xl border border-slate-200/70 shadow-2xs">
                <button
                  type="button"
                  onClick={() => handleSelectTab('tahun')}
                  className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    activeTab === 'tahun'
                      ? 'bg-white text-emerald-800 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Calendar
                    size={15}
                    className={activeTab === 'tahun' ? 'text-emerald-600' : 'text-slate-400'}
                  />
                  <span>Tahun</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTab('kitab')}
                  className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    activeTab === 'kitab'
                      ? 'bg-white text-emerald-800 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <BookMarked
                    size={15}
                    className={activeTab === 'kitab' ? 'text-emerald-600' : 'text-slate-400'}
                  />
                  <span>Kitab</span>
                </button>

                <button
                  type="button"
                  onClick={() => handleSelectTab('tema')}
                  className={`flex items-center gap-2 px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition cursor-pointer ${
                    activeTab === 'tema'
                      ? 'bg-white text-emerald-800 shadow-xs font-bold'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Tags
                    size={15}
                    className={activeTab === 'tema' ? 'text-emerald-600' : 'text-slate-400'}
                  />
                  <span>Tema</span>
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="max-w-lg mx-auto relative">
              <Search
                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                size={18}
              />
              <input
                type="text"
                placeholder={searchPlaceholder}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-white border border-slate-200 focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 rounded-full pl-12 pr-10 py-3 text-sm outline-none transition-all shadow-sm font-medium text-slate-700"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="absolute right-4 top-1/2 -translate-y-1/2 text-xs text-slate-400 hover:text-slate-600 font-semibold cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            {/* ============================================================== */}
            {/* TAB 1: TAHUN                                                   */}
            {/* ============================================================== */}
            {activeTab === 'tahun' && (
              <>
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <Calendar size={16} className="text-emerald-600" />
                    <span>Arsip Berdasarkan Tahun</span>
                  </h2>
                  <span className="text-xs text-slate-400 font-medium">
                    {filteredYears.length} Tahun
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
                  {filteredYears.map((year, index) => {
                    const count = yearCounts[year] || 0;
                    return (
                      <Link
                        href={`/bap/${year}`}
                        key={year}
                        className="group bg-white border border-slate-200 rounded-2xl p-4 hover:border-emerald-300 hover:shadow-md transition-all flex items-center justify-between"
                      >
                        <div className="flex items-center gap-4">
                          <div className="w-10 h-10 shrink-0 bg-emerald-50 group-hover:bg-emerald-100 transition-colors flex items-center justify-center transform rotate-45 rounded">
                            <span className="transform -rotate-45 font-bold text-sm text-emerald-700">
                              {index + 1}
                            </span>
                          </div>
                          <div>
                            <h3 className="font-extrabold text-[15px] text-slate-800 leading-tight group-hover:text-emerald-700 transition-colors">
                              Tahun {year}
                            </h3>
                            <p className="text-[11px] text-slate-500 font-semibold mt-1 flex items-center gap-1.5">
                              <span
                                className={
                                  count > 0
                                    ? 'text-emerald-700 font-bold'
                                    : 'text-slate-400 font-normal'
                                }
                              >
                                {count > 0 ? `${count} Edisi Brosur` : 'Belum Ada Edisi'}
                              </span>
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <ScrollText className="w-5 h-5 text-slate-300 group-hover:text-emerald-500 transition-colors" />
                        </div>
                      </Link>
                    );
                  })}

                  {filteredYears.length === 0 && searchResults.length === 0 && !isSearching && (
                    <div className="col-span-full text-center py-12 text-slate-500 font-medium">
                      {loadingYears ? (
                        <div className="flex flex-col items-center justify-center gap-2">
                          <Loader2 className="animate-spin text-emerald-600" size={24} />
                          <span className="text-xs text-slate-400">Memuat data arsip tahun...</span>
                        </div>
                      ) : (
                        `Tahun atau Judul "${search}" tidak ditemukan.`
                      )}
                    </div>
                  )}
                </div>

                {search.length >= 2 && searchResults.length > 0 && (
                  <div className="mt-10">
                    <h2 className="text-lg font-bold text-slate-800 mb-4 flex items-center gap-2">
                      <BookOpen className="text-emerald-600" size={18} />
                      Hasil Pencarian Judul Brosur ({searchResults.length})
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 w-full">
                      {searchResults.map((brosur) => (
                        <Link
                          href={buildBrosurPublicHref(brosur)}
                          key={brosur.id}
                          className="group bg-white border border-slate-200 p-5 rounded-2xl hover:border-emerald-300 hover:shadow-md transition-all flex items-start gap-4"
                        >
                          <div className="w-10 h-10 shrink-0 bg-emerald-50 text-emerald-600 group-hover:bg-emerald-500 group-hover:text-white transition-colors rounded-xl flex items-center justify-center mt-0.5">
                            <BookOpen size={18} />
                          </div>
                          <div>
                            <h3 className="font-bold text-slate-800 text-[15px] group-hover:text-emerald-700 leading-snug line-clamp-3">
                              {brosur.judul}
                            </h3>
                            <p className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mt-2">
                              Tahun {brosur.tahun}
                            </p>
                          </div>
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {isSearching && (
                  <div className="text-center py-10 text-emerald-600 font-medium animate-pulse text-sm">
                    Mencari judul brosur...
                  </div>
                )}
              </>
            )}

            {/* ============================================================== */}
            {/* TAB 2: KITAB (Al-Qur'an di atas + Kitab Hadits Rujukan)       */}
            {/* ============================================================== */}
            {activeTab === 'kitab' && (
              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                    <BookMarked size={16} className="text-emerald-600" />
                    <span>Berdasarkan Kitab Rujukan</span>
                  </h2>
                  <span className="text-xs text-slate-400 font-medium">
                    {(showQuranCard ? 1 : 0) + filteredHadistKitabs.length} Kitab
                  </span>
                </div>

                {loadingKitabs && kitabs.length === 0 ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
                    <Loader2 className="animate-spin text-emerald-600" size={28} />
                    <span className="text-xs font-medium">Memuat daftar Al-Qur&apos;an &amp; Kitab Hadits...</span>
                  </div>
                ) : (
                  <>
                    {/* Kartu Khusus Al-Qur'an (Selalu paling atas di halaman 1) */}
                    {showQuranCard && quranKitab && safeKitabPage === 1 && (
                      <Link
                        href="/bap/kitab/al-quran"
                        className="block group bg-gradient-to-br from-emerald-700 via-emerald-800 to-teal-900 text-white rounded-3xl p-6 shadow-md hover:shadow-xl transition-all relative overflow-hidden"
                      >
                        <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="flex items-start gap-4">
                            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                              <Sparkles className="w-6 h-6 text-emerald-200" />
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/20 text-emerald-50">
                                  Sumber Utama • 114 Surah Lengkap
                                </span>
                                <span className="text-[11px] font-semibold text-emerald-100">
                                  {quranKitab.count.toLocaleString('id-ID')} Ayat Terhubung Brosur
                                </span>
                              </div>
                              <h3 className="text-xl font-extrabold mt-1.5 group-hover:text-emerald-100 transition-colors">
                                {quranKitab.title || "Al-Qur'anul Karim (114 Surah)"}
                              </h3>
                              <p className="text-xs sm:text-sm text-emerald-100/90 mt-1 max-w-2xl leading-relaxed">
                                {quranKitab.desc}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 self-start sm:self-center">
                            <div className="px-3.5 py-2 rounded-xl bg-white/15 border border-white/20 text-xs font-bold">
                              {quranKitab.brosurCount} Brosur
                            </div>
                            <span className="inline-flex items-center gap-1 px-4 py-2 rounded-xl bg-white text-emerald-900 font-bold text-xs group-hover:bg-emerald-50 transition">
                              <span>Buka Surah</span>
                              <ChevronRight size={14} />
                            </span>
                          </div>
                        </div>
                      </Link>
                    )}

                    {/* Grid Kitab Hadits */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                      {paginatedHadistKitabs.map((kitab) => {
                        const isUnknown = kitab.slug === 'tidak-dikenal';
                        return (
                          <Link
                            key={kitab.slug}
                            href={`/bap/kitab/${kitab.slug}`}
                            className={`group bg-white border rounded-2xl p-5 hover:shadow-md transition-all flex flex-col justify-between ${
                              isUnknown
                                ? 'border-slate-200/80 hover:border-amber-300'
                                : 'border-slate-200 hover:border-emerald-300'
                            }`}
                          >
                            <div>
                              <div className="flex items-center justify-between gap-2 mb-3">
                                <span
                                  className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${
                                    kitab.isKutubutTisah
                                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                                      : isUnknown
                                        ? 'bg-amber-50 text-amber-700 border border-amber-200/70'
                                        : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {kitab.isKutubutTisah
                                    ? "Kutubut Tis'ah"
                                    : isUnknown
                                      ? 'Perlu Identifikasi'
                                      : 'Kitab Rujukan'}
                                </span>
                                <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full">
                                  {kitab.count.toLocaleString('id-ID')} Dalil
                                </span>
                              </div>

                              <h3 className="font-bold text-base text-slate-900 group-hover:text-emerald-700 transition-colors">
                                {kitab.nama}
                              </h3>
                              <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                                {kitab.desc || kitab.title}
                              </p>
                            </div>

                            <div className="pt-3.5 mt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                              <span className="text-slate-500 font-medium flex items-center gap-1">
                                <FileText size={13} className="text-emerald-600" />
                                {kitab.brosurCount} Brosur terkait
                              </span>
                              <span className="font-semibold text-emerald-700 inline-flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                                Detail <ChevronRight size={14} />
                              </span>
                            </div>
                          </Link>
                        );
                      })}
                    </div>

                    {totalKitabPages > 1 && (
                      <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl px-4 py-3 text-xs text-slate-500">
                        <span>
                          Menampilkan{' '}
                          <strong className="text-slate-800">
                            {(safeKitabPage - 1) * KITAB_PER_PAGE + 1}–
                            {Math.min(safeKitabPage * KITAB_PER_PAGE, filteredHadistKitabs.length)}
                          </strong>{' '}
                          dari{' '}
                          <strong className="text-slate-800">
                            {filteredHadistKitabs.length}
                          </strong>{' '}
                          kitab hadits
                        </span>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => handleSelectKitabPage(Math.max(1, safeKitabPage - 1))}
                            disabled={safeKitabPage === 1}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition inline-flex items-center gap-1 font-semibold text-slate-700 cursor-pointer"
                          >
                            <ChevronLeft size={14} />
                            <span>Prev</span>
                          </button>

                          {Array.from({ length: totalKitabPages }, (_, i) => i + 1).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => handleSelectKitabPage(p)}
                              className={`w-8 h-8 rounded-lg text-xs font-bold transition cursor-pointer ${
                                p === safeKitabPage
                                  ? 'bg-emerald-700 text-white shadow-xs'
                                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {p}
                            </button>
                          ))}

                          <button
                            type="button"
                            onClick={() =>
                              handleSelectKitabPage(Math.min(totalKitabPages, safeKitabPage + 1))
                            }
                            disabled={safeKitabPage >= totalKitabPages}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition inline-flex items-center gap-1 font-semibold text-slate-700 cursor-pointer"
                          >
                            <span>Next</span>
                            <ChevronRight size={14} />
                          </button>
                        </div>
                      </div>
                    )}

                    {!showQuranCard && filteredHadistKitabs.length === 0 && (
                      <div className="text-center py-12 text-slate-500 text-sm">
                        Kitab &quot;{search}&quot; tidak ditemukan.
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* ============================================================== */}
            {/* TAB 3: TEMA (Koleksi Tematik Brosur + Tema Pembahasan Dalil)   */}
            {/* ============================================================== */}
            {activeTab === 'tema' && (
              <div className="space-y-8">
                {loadingTema && !temaLoaded ? (
                  <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
                    <Loader2 className="animate-spin text-emerald-600" size={28} />
                    <span className="text-xs font-medium">Memuat Koleksi Tematik &amp; Tema Dalil...</span>
                  </div>
                ) : (
                  <>
                    {/* Bagian 1: Koleksi Tematik Brosur (/koleksi/[slug]) */}
                    <section className="space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                          <FolderArchive size={16} className="text-emerald-600" />
                          <span>Koleksi Tematik Brosur</span>
                        </h2>
                        <Link
                          href="/koleksi"
                          className="text-xs font-semibold text-emerald-700 hover:underline"
                        >
                          Lihat Semua ({filteredFolders.length})
                        </Link>
                      </div>

                      {filteredFolders.length === 0 ? (
                        <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-6 text-center text-xs text-slate-500">
                          {search
                            ? `Tidak ada koleksi tematik yang cocok dengan "${search}".`
                            : 'Belum ada koleksi tematik aktif.'}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {filteredFolders.map((folder) => (
                            <Link
                              key={folder.id}
                              href={`/koleksi/${folder.slug}`}
                              className="group bg-white border border-slate-200 rounded-2xl p-5 hover:border-emerald-300 hover:shadow-md transition-all flex flex-col justify-between"
                            >
                              <div>
                                <div className="flex items-center justify-between gap-2 mb-3">
                                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                                    <FolderArchive size={17} />
                                  </div>
                                  <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                                    {folder.count || 0} Brosur
                                  </span>
                                </div>
                                <h3 className="font-bold text-slate-900 text-[15px] group-hover:text-emerald-700 transition-colors">
                                  {folder.name}
                                </h3>
                                <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                                  {folder.description || `Kumpulan brosur koleksi ${folder.name}`}
                                </p>
                              </div>
                              <div className="pt-3 mt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400 group-hover:text-emerald-700">
                                <span className="font-mono text-[10px]">/koleksi/{folder.slug}</span>
                                <ChevronRight size={14} />
                              </div>
                            </Link>
                          ))}
                        </div>
                      )}
                    </section>

                    {/* Bagian 2: Tema Pembahasan Dalil (/bap/tema/[slug]) */}
                    <section className="space-y-3.5">
                      <div className="flex items-center justify-between">
                        <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                          <Tags size={16} className="text-emerald-600" />
                          <span>Tema Pembahasan Dalil</span>
                        </h2>
                        <span className="text-xs text-slate-400 font-medium">
                          {filteredTemas.length} Tema
                        </span>
                      </div>

                      {filteredTemas.length === 0 ? (
                        <div className="bg-slate-50 border border-slate-200/70 rounded-2xl p-6 text-center text-xs text-slate-500">
                          {search
                            ? `Tidak ada tema pembahasan yang cocok dengan "${search}".`
                            : 'Belum ada tema pembahasan dalil.'}
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                          {filteredTemas.map((tema) => {
                            const style = getTemaStyle(tema.warna_badge);
                            const temaSlug = slugifyTema(tema.nama_kelompok) || tema.id;
                            return (
                              <Link
                                key={tema.id}
                                href={`/bap/tema/${temaSlug}`}
                                className="group bg-white border border-slate-200 rounded-2xl p-5 hover:border-emerald-300 hover:shadow-md transition-all flex flex-col justify-between"
                              >
                                <div>
                                  <div className="flex items-center justify-between gap-2 mb-3">
                                    <span
                                      className={`inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full border ${style.bg} ${style.text} ${style.border}`}
                                    >
                                      <Tags size={10} />
                                      Tema Dalil
                                    </span>
                                    <span className="text-[11px] font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full">
                                      {tema.stats?.totalHadist || 0} Dalil
                                    </span>
                                  </div>
                                  <h3 className="font-bold text-slate-900 text-[15px] group-hover:text-emerald-700 transition-colors">
                                    {tema.nama_kelompok}
                                  </h3>
                                  <p className="text-xs text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                                    {tema.deskripsi || 'Kumpulan dalil Al-Qur\'an & Hadits tematik.'}
                                  </p>
                                </div>

                                <div className="pt-3.5 mt-4 border-t border-slate-100 flex items-center justify-between text-xs">
                                  <span className="text-slate-500 font-medium flex items-center gap-1">
                                    <FileText size={13} className="text-emerald-600" />
                                    {tema.stats?.totalBrosur || 0} Brosur terkait
                                  </span>
                                  <span className="font-semibold text-emerald-700 inline-flex items-center gap-0.5 group-hover:translate-x-0.5 transition-transform">
                                    Buka Tema <ChevronRight size={14} />
                                  </span>
                                </div>
                              </Link>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
