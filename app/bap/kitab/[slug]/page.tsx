'use client';

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import {
  ArrowLeft,
  BookMarked,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileText,
  Filter,
  Loader2,
  Menu,
  ScrollText,
  Search,
  Sparkles,
  Tags,
} from 'lucide-react';
import MainSidebar from '@/app/components/MainSidebar';
import HeaderUserDropdown from '@/app/components/HeaderUserDropdown';
import { buildBrosurPublicHref, getTemaStyle, slugifyTema } from '@/utils/temaSlugHelper';
import { showSnackbar } from '@/utils/snackbar';

export default function BapKitabDetailPage() {
  const params = useParams();
  const slug = decodeURIComponent(String(params?.slug || '')).toLowerCase();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<any>(null);

  // Shared filter state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  // Al-Qur'an specific state
  const [surahId, setSurahId] = useState<number>(1);
  const [quranViewMode, setQuranViewMode] = useState<'complete' | 'brosur_only'>('complete');
  const [onlyCitedSurahs, setOnlyCitedSurahs] = useState(false);
  const [surahSearch, setSurahSearch] = useState('');

  // Standard Kitab specific state
  const [juzFilter, setJuzFilter] = useState('');
  const [showBrosursPanel, setShowBrosursPanel] = useState(false);

  // Copy menu state (default: 'all' = Semuanya)
  const [copyMode, setCopyMode] = useState<'all' | 'arabic' | 'translation'>('all');
  const [openCopyMenuKey, setOpenCopyMenuKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopyDalil = async (
    itemKey: string,
    data: {
      arabic?: string | null;
      translation?: string | null;
      reference?: string | null;
      brosurTitle?: string | null;
    },
    modeOverride?: 'all' | 'arabic' | 'translation'
  ) => {
    const activeMode = modeOverride || copyMode;
    if (modeOverride) setCopyMode(modeOverride);
    setOpenCopyMenuKey(null);

    const arab = (data.arabic || '').trim();
    const terj = (data.translation || '').trim();
    const ref = (data.reference || '').trim();
    const brosur = (data.brosurTitle || '').trim();

    const parts: string[] = [];
    if (activeMode === 'arabic') {
      if (arab && arab !== '-') parts.push(arab);
    } else if (activeMode === 'translation') {
      if (terj) parts.push(terj);
    } else {
      if (arab && arab !== '-') parts.push(arab);
      if (terj) parts.push(terj);
      const meta: string[] = [];
      if (ref) meta.push(`Sumber: ${ref}`);
      if (brosur) meta.push(`Brosur: ${brosur}`);
      if (meta.length > 0) parts.push(meta.join('\n'));
    }

    if (parts.length === 0) {
      if (arab && arab !== '-') parts.push(arab);
      else if (terj) parts.push(terj);
    }

    const finalText = `${parts.join('\n\n')}\n\n- Pustaka MTA`;
    try {
      await navigator.clipboard.writeText(finalText);
      setCopiedKey(itemKey);
      showSnackbar({
        title: 'Dalil Tersalin',
        message: `${activeMode === 'all' ? 'Semuanya' : activeMode === 'arabic' ? 'Hanya Arabic' : 'Artinya Saja'} — Pustaka MTA`,
        variant: 'success',
        durationMs: 2500,
      });
      setTimeout(() => {
        setCopiedKey((prev) => (prev === itemKey ? null : prev));
      }, 2000);
    } catch {
      showSnackbar({
        title: 'Gagal Menyalin',
        message: 'Tidak dapat mengakses clipboard browser.',
        variant: 'error',
      });
    }
  };

  // Read initial ?surah= if Al-Qur'an
  useEffect(() => {
    try {
      const sp = new URLSearchParams(window.location.search);
      const s = parseInt(sp.get('surah') || '', 10);
      if (!isNaN(s) && s >= 1 && s <= 114) {
        setSurahId(s);
      }
    } catch {}
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchDetail = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('limit', slug === 'al-quran' || slug === 'quran' || slug === 'alquran' ? '50' : '25');
      if (debouncedSearch) qs.set('search', debouncedSearch);

      if (slug === 'al-quran' || slug === 'quran' || slug === 'alquran') {
        qs.set('surah_id', String(surahId));
        qs.set('mode', quranViewMode);
      } else {
        if (juzFilter) qs.set('juz', juzFilter);
      }

      const res = await fetch(`/api/hadist/kitab/${encodeURIComponent(slug)}?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Gagal memuat detail kitab');
      }
      setPayload(json);
    } catch (err: any) {
      setError(err?.message || 'Terjadi kesalahan saat memuat kitab');
    } finally {
      setLoading(false);
    }
  }, [slug, page, debouncedSearch, surahId, quranViewMode, juzFilter]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const isQuran = Boolean(payload?.isQuran) || slug === 'al-quran' || slug === 'quran' || slug === 'alquran';
  const kitab = payload?.kitab;

  const filteredSurahs = useMemo(() => {
    const list: any[] = Array.isArray(payload?.surahs) ? payload.surahs : [];
    const q = surahSearch.trim().toLowerCase();
    return list.filter((s) => {
      if (onlyCitedSurahs && (s.brosur_ref_count || 0) === 0) return false;
      if (!q) return true;
      return (
        String(s.id).includes(q) ||
        (s.nama_latin || '').toLowerCase().includes(q) ||
        (s.arti || '').toLowerCase().includes(q)
      );
    });
  }, [payload?.surahs, onlyCitedSurahs, surahSearch]);

  const handleSelectSurah = (id: number) => {
    setSurahId(id);
    setPage(1);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('surah', String(id));
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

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
              <Link href="/bap?tab=kitab" className="text-slate-400 hover:text-slate-600 transition shrink-0">
                Brosur
              </Link>
              <span className="text-slate-300">/</span>
              <Link href="/bap?tab=kitab" className="text-slate-400 hover:text-slate-600 transition hidden sm:inline shrink-0">
                Kitab
              </Link>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <span className="text-emerald-700 font-semibold truncate">
                {kitab?.nama || slug}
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
            {/* Back Link */}
            <div className="flex items-center justify-between flex-wrap gap-2">
              <Link
                href="/bap?tab=kitab"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 bg-slate-50 hover:bg-emerald-50 px-3.5 py-2 rounded-xl border border-slate-200/80 transition"
              >
                <ArrowLeft size={14} />
                <span>Kembali ke Daftar Kitab</span>
              </Link>
              <span className="text-[11px] font-mono text-slate-400">
                /bap/kitab/{slug}
              </span>
            </div>

            {loading && !payload ? (
              <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
                <Loader2 className="animate-spin text-emerald-600" size={30} />
                <span className="text-xs font-medium">Memuat detail {slug}...</span>
              </div>
            ) : error && !payload ? (
              <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center text-rose-700 text-sm">
                {error}
              </div>
            ) : isQuran ? (
              /* ============================================================== */
              /* TAMPILAN KHUSUS AL-QUR'AN (114 SURAH + NOTE BROSUR)           */
              /* ============================================================== */
              <div className="space-y-6">
                {/* Banner Al-Qur'an */}
                <div className="bg-gradient-to-br from-emerald-700 via-emerald-800 to-teal-900 text-white rounded-3xl p-6 sm:p-7 shadow-md">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/20 flex items-center justify-center shrink-0">
                        <Sparkles className="w-6 h-6 text-emerald-200" />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-white/20 text-emerald-50">
                          Al-Qur&apos;anul Karim • 114 Surah
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-extrabold mt-1.5">
                          {kitab?.title || "Al-Qur'anul Karim"}
                        </h1>
                        <p className="text-xs sm:text-sm text-emerald-100/90 mt-1 max-w-2xl">
                          {kitab?.desc ||
                            'Ayat Al-Qur\'an lengkap urut Surah 1–114 beserta tautan Note Brosur Ahad Pagi yang mengutipnya.'}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      <div className="px-3.5 py-2 rounded-xl bg-white/15 border border-white/20 text-xs font-bold">
                        {payload?.stats?.totalQuranCitations || 0} Rujukan Ayat
                      </div>
                      <div className="px-3.5 py-2 rounded-xl bg-white/15 border border-white/20 text-xs font-bold">
                        {Array.isArray(payload?.related_brosurs) ? payload.related_brosurs.length : 0} Brosur
                      </div>
                    </div>
                  </div>
                </div>

                {/* Layout 2 Kolom: Daftar Surah (Kiri/Atas) + Ayat & Note Brosur (Kanan) */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                  {/* Panel Daftar 114 Surah */}
                  <div className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-4 space-y-3 lg:sticky lg:top-4">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                        Pilih Surah ({filteredSurahs.length})
                      </h2>
                      <button
                        type="button"
                        onClick={() => setOnlyCitedSurahs((v) => !v)}
                        className={`text-[10px] font-bold px-2.5 py-1 rounded-full border transition cursor-pointer ${
                          onlyCitedSurahs
                            ? 'bg-emerald-700 text-white border-emerald-700'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {onlyCitedSurahs ? 'Ada Note Brosur ✓' : 'Hanya Note Brosur'}
                      </button>
                    </div>

                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                      <input
                        type="text"
                        value={surahSearch}
                        onChange={(e) => setSurahSearch(e.target.value)}
                        placeholder="Cari nama/nomor surah..."
                        className="w-full pl-8 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                      />
                    </div>

                    <div className="max-h-[360px] lg:max-h-[520px] overflow-y-auto space-y-1.5 pr-1 custom-scrollbar">
                      {filteredSurahs.map((s) => {
                        const isActive = s.id === surahId;
                        const refCount = s.brosur_ref_count || 0;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => handleSelectSurah(s.id)}
                            className={`w-full text-left px-3 py-2.5 rounded-xl border transition flex items-center justify-between gap-2 cursor-pointer ${
                              isActive
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-900 shadow-2xs'
                                : 'bg-white border-slate-100 hover:border-emerald-200 hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span
                                className={`w-7 h-7 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 ${
                                  isActive
                                    ? 'bg-emerald-700 text-white'
                                    : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {s.id}
                              </span>
                              <div className="min-w-0">
                                <p className="text-xs font-bold truncate">{s.nama_latin}</p>
                                <p className="text-[10px] text-slate-400 truncate">
                                  {s.arti} • {s.jumlah_ayat} Ayat
                                </p>
                              </div>
                            </div>
                            {refCount > 0 && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 shrink-0">
                                {refCount} Note
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Panel Ayat Surah Terpilih */}
                  <div className="lg:col-span-8 space-y-4">
                    {/* Header Surah Aktif + Filter */}
                    <div className="bg-slate-50/80 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                      <div className="flex items-center justify-between flex-wrap gap-2">
                        <div>
                          <h2 className="text-lg font-extrabold text-slate-900 flex items-center gap-2">
                            <span>
                              QS. {payload?.activeSurah?.nama_latin || `Surah ${surahId}`}
                            </span>
                            {payload?.activeSurah?.nama_arab && (
                              <span className="text-emerald-700 font-serif text-xl">
                                {payload.activeSurah.nama_arab}
                              </span>
                            )}
                          </h2>
                          <p className="text-xs text-slate-500">
                            {payload?.activeSurah?.arti} • {payload?.activeSurah?.jumlah_ayat || 0} Ayat •{' '}
                            <strong className="text-emerald-700">
                              {payload?.stats?.activeSurahCitations || 0} Note Brosur
                            </strong>
                          </p>
                        </div>

                        <div className="flex items-center gap-1 p-1 bg-white rounded-xl border border-slate-200">
                          <button
                            type="button"
                            onClick={() => {
                              setQuranViewMode('complete');
                              setPage(1);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                              quranViewMode === 'complete'
                                ? 'bg-emerald-700 text-white'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            Semua Ayat
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setQuranViewMode('brosur_only');
                              setPage(1);
                            }}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                              quranViewMode === 'brosur_only'
                                ? 'bg-emerald-700 text-white'
                                : 'text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            Ada Note Brosur
                          </button>
                        </div>
                      </div>

                      <div className="relative">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={15} />
                        <input
                          type="text"
                          value={searchInput}
                          onChange={(e) => setSearchInput(e.target.value)}
                          placeholder="Cari nomor ayat, lafal, terjemahan, atau judul brosur..."
                          className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                        />
                      </div>
                    </div>

                    {loading ? (
                      <div className="py-12 flex justify-center">
                        <Loader2 className="animate-spin text-emerald-600" size={26} />
                      </div>
                    ) : !Array.isArray(payload?.ayats) || payload.ayats.length === 0 ? (
                      <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-xs text-slate-500">
                        {quranViewMode === 'brosur_only'
                          ? 'Belum ada catatan brosur pada surah ini. Pindah ke tab "Semua Ayat" untuk membaca seluruh ayat.'
                          : 'Ayat tidak ditemukan untuk pencarian tersebut.'}
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {payload.ayats.map((ayat: any) => {
                          const notes: any[] = Array.isArray(ayat.brosur_notes)
                            ? ayat.brosur_notes
                            : [];
                          return (
                            <div
                              key={ayat.id || ayat.nomor_ayat}
                              className={`bg-white border rounded-2xl p-5 space-y-3 ${
                                notes.length > 0
                                  ? 'border-emerald-200 shadow-2xs'
                                  : 'border-slate-200/80'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-3 py-1 rounded-full">
                                  QS. {surahId}:{ayat.nomor_ayat}
                                </span>
                                <div className="flex items-center gap-2">
                                  {notes.length > 0 && (
                                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full">
                                      <ScrollText size={11} />
                                      {notes.length} Note Brosur
                                    </span>
                                  )}
                                  {(() => {
                                    const key = `quran-${ayat.id || ayat.nomor_ayat}`;
                                    const surahLabel = `${payload?.activeSurah?.nama_latin || `Surah ${surahId}`} : ${ayat.nomor_ayat}`;
                                    return (
                                      <div className="relative inline-flex items-center">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleCopyDalil(key, {
                                              arabic: ayat.teks_arab,
                                              translation: ayat.teks_indonesia,
                                              reference: `QS. ${surahLabel}`,
                                            })
                                          }
                                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-l-lg border text-[11px] font-semibold transition cursor-pointer ${
                                            copiedKey === key
                                              ? 'bg-emerald-600 text-white border-emerald-600'
                                              : 'bg-slate-50 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border-slate-200'
                                          }`}
                                          title={`Salin (${copyMode === 'all' ? 'Semuanya' : copyMode === 'arabic' ? 'Hanya Arabic' : 'Artinya Saja'})`}
                                        >
                                          {copiedKey === key ? <Check size={12} /> : <Copy size={12} />}
                                          <span>{copiedKey === key ? 'Tersalin' : 'Copy'}</span>
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setOpenCopyMenuKey((prev) => (prev === key ? null : key))}
                                          className="inline-flex items-center justify-center px-1.5 py-1 rounded-r-lg border border-l-0 border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 transition cursor-pointer"
                                          title="Pilih mode salin"
                                        >
                                          <ChevronDown size={12} />
                                        </button>
                                        {openCopyMenuKey === key && (
                                          <div className="absolute right-0 top-full mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-30 text-xs">
                                            {[
                                              { id: 'all' as const, label: 'Semuanya (Default)' },
                                              { id: 'arabic' as const, label: 'Hanya Arabic' },
                                              { id: 'translation' as const, label: 'Artinya Saja' },
                                            ].map((opt) => (
                                              <button
                                                key={opt.id}
                                                type="button"
                                                onClick={() =>
                                                  handleCopyDalil(
                                                    key,
                                                    {
                                                      arabic: ayat.teks_arab,
                                                      translation: ayat.teks_indonesia,
                                                      reference: `QS. ${surahLabel}`,
                                                    },
                                                    opt.id
                                                  )
                                                }
                                                className={`w-full text-left px-3 py-1.5 hover:bg-emerald-50 hover:text-emerald-700 flex items-center justify-between cursor-pointer ${
                                                  copyMode === opt.id ? 'font-bold text-emerald-700 bg-emerald-50/50' : 'text-slate-700'
                                                }`}
                                              >
                                                <span>{opt.label}</span>
                                                {copyMode === opt.id && <Check size={12} />}
                                              </button>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })()}
                                </div>
                              </div>

                              {ayat.teks_arab && (
                                <p
                                  dir="rtl"
                                  className="text-right text-xl sm:text-2xl leading-loose text-slate-900 font-serif"
                                >
                                  {ayat.teks_arab}
                                </p>
                              )}
                              {ayat.teks_latin && (
                                <p className="text-xs italic text-emerald-700 leading-relaxed">
                                  {ayat.teks_latin}
                                </p>
                              )}
                              {ayat.teks_indonesia && (
                                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                                  {ayat.teks_indonesia}
                                </p>
                              )}

                              {notes.length > 0 && (
                                <div className="pt-3 border-t border-slate-100 space-y-2">
                                  <p className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                                    Dirujuk dalam Brosur MTA:
                                  </p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    {notes.map((n: any, idx: number) => (
                                      <Link
                                        key={n.id || idx}
                                        href={buildBrosurPublicHref(n.brosur)}
                                        className="p-2.5 rounded-xl bg-emerald-50/60 hover:bg-emerald-100/70 border border-emerald-200/70 transition flex items-start justify-between gap-2 group"
                                      >
                                        <div className="min-w-0">
                                          <p className="text-xs font-bold text-emerald-900 truncate group-hover:underline">
                                            {n.brosur?.judul || 'Brosur Ahad Pagi'}
                                          </p>
                                          <p className="text-[10px] text-emerald-700 mt-0.5">
                                            {n.brosur?.tahun ? `Tahun ${n.brosur.tahun}` : 'Arsip Brosur'}
                                            {n.kelompok?.nama_kelompok ? ` • ${n.kelompok.nama_kelompok}` : ''}
                                          </p>
                                        </div>
                                        <ChevronRight size={14} className="text-emerald-700 shrink-0 mt-0.5" />
                                      </Link>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Pagination Surah Ayats */}
                    {payload?.pagination?.totalPages > 1 && (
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
                          Halaman {payload.pagination.page} / {payload.pagination.totalPages}
                        </span>
                        <button
                          type="button"
                          disabled={page >= payload.pagination.totalPages}
                          onClick={() => setPage((p) => p + 1)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                        >
                          Berikutnya <ChevronRight size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              /* ============================================================== */
              /* TAMPILAN KITAB HADITS (BUKHARI, MUSLIM, ABU DAUD, DLL)         */
              /* ============================================================== */
              <div className="space-y-6">
                {/* Banner Kitab Hadits */}
                <div className="bg-gradient-to-br from-slate-50 via-emerald-50/40 to-teal-50/30 border border-slate-200/80 rounded-3xl p-6 sm:p-7">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-start gap-4">
                      <div className="w-12 h-12 rounded-2xl bg-emerald-700 text-white flex items-center justify-center shrink-0 shadow-sm">
                        <BookMarked size={24} />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          {kitab?.isKutubutTisah ? "Kutubut Tis'ah" : 'Kitab Rujukan Hadits'}
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 mt-1.5">
                          {kitab?.nama || slug}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
                          {kitab?.desc || kitab?.title}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <span className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-800">
                        {payload?.totalAllInKitab || 0} Dalil
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowBrosursPanel((v) => !v)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition cursor-pointer inline-flex items-center gap-1.5"
                      >
                        <FileText size={13} />
                        <span>
                          {Array.isArray(payload?.related_brosurs)
                            ? `${payload.related_brosurs.length} Brosur Terkait`
                            : 'Brosur Terkait'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>

                {/* Panel Brosur Terkait (opsional dibuka) */}
                {showBrosursPanel && Array.isArray(payload?.related_brosurs) && (
                  <div className="bg-emerald-50/40 border border-emerald-200/80 rounded-2xl p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xs font-bold text-emerald-900 uppercase tracking-wider">
                        Brosur Ahad Pagi yang Merujuk Kitab {kitab?.nama}
                      </h3>
                      <button
                        type="button"
                        onClick={() => setShowBrosursPanel(false)}
                        className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                      >
                        Tutup
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 max-h-72 overflow-y-auto pr-1">
                      {payload.related_brosurs.map((b: any) => (
                        <Link
                          key={b.id}
                          href={buildBrosurPublicHref(b)}
                          className="p-3 rounded-xl bg-white border border-emerald-200/60 hover:border-emerald-400 transition flex items-center justify-between gap-2 group"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-800 truncate group-hover:text-emerald-700">
                              {b.judul}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {b.tahun ? `Tahun ${b.tahun} • ` : ''}
                              {b.item_count} kutipan
                            </p>
                          </div>
                          <ChevronRight size={14} className="text-slate-400 group-hover:text-emerald-700 shrink-0" />
                        </Link>
                      ))}
                    </div>
                  </div>
                )}

                {/* Filter & Search Bar */}
                <div className="flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Cari teks Arab, terjemah, nomor hadits, perawi, atau judul brosur..."
                      className="w-full pl-10 pr-4 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                    />
                  </div>

                  {Array.isArray(payload?.availableJuz) && payload.availableJuz.length > 0 && (
                    <div className="flex items-center gap-2">
                      <Filter size={14} className="text-slate-400 shrink-0" />
                      <select
                        value={juzFilter}
                        onChange={(e) => {
                          setJuzFilter(e.target.value);
                          setPage(1);
                        }}
                        className="px-3.5 py-2.5 text-xs font-semibold bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                      >
                        <option value="">Semua Juz ({payload.availableJuz.length})</option>
                        {payload.availableJuz.map((j: number) => (
                          <option key={j} value={String(j)}>
                            Juz {j}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Daftar Hadits */}
                {loading ? (
                  <div className="py-12 flex justify-center">
                    <Loader2 className="animate-spin text-emerald-600" size={26} />
                  </div>
                ) : !Array.isArray(payload?.items) || payload.items.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
                    Tidak ada hadits yang cocok dengan filter saat ini.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {payload.items.map((item: any, idx: number) => {
                      const tema = item.kelompok_hadist;
                      const temaStyle = getTemaStyle(tema?.warna_badge);
                      const temaSlug = tema?.nama_kelompok ? slugifyTema(tema.nama_kelompok) : '';
                      return (
                        <div
                          key={item.id || idx}
                          className="bg-white border border-slate-200 rounded-2xl p-5 space-y-3 hover:border-emerald-200 transition"
                        >
                          <div className="flex items-center justify-between flex-wrap gap-2">
                            <div className="flex items-center flex-wrap gap-1.5">
                              {item.juz && (
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                  Juz {item.juz}
                                </span>
                              )}
                              {item.halaman && (
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700">
                                  Hal {item.halaman}
                                </span>
                              )}
                              {item.no_hadist && (
                                <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/70">
                                  No. {item.no_hadist}
                                </span>
                              )}
                              {item.rawi_teratas && (
                                <span className="text-[11px] font-medium text-slate-500">
                                  • {item.rawi_teratas}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-2 flex-wrap">
                              {tema?.nama_kelompok && temaSlug && (
                                <Link
                                  href={`/bap/tema/${temaSlug}`}
                                  className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full border hover:opacity-85 transition ${temaStyle.bg} ${temaStyle.text} ${temaStyle.border}`}
                                >
                                  <Tags size={10} />
                                  {tema.nama_kelompok}
                                </Link>
                              )}

                              {(() => {
                                const key = `hadist-${item.id || idx}`;
                                const refParts = [
                                  kitab?.nama || item.rawi_kitab || slug,
                                  item.juz ? `Juz ${item.juz}` : '',
                                  item.halaman ? `Hal ${item.halaman}` : '',
                                  item.no_hadist ? `No. ${item.no_hadist}` : '',
                                ].filter(Boolean);
                                const refText = item.perawi_sumber || refParts.join(', ');
                                const brosurText = item.brosur
                                  ? `${item.brosur.judul}${item.brosur.tahun ? ` (${item.brosur.tahun})` : ''}`
                                  : '';
                                return (
                                  <div className="relative inline-flex items-center">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopyDalil(key, {
                                          arabic: item.kutipan_arab,
                                          translation: item.terjemahan,
                                          reference: refText,
                                          brosurTitle: brosurText,
                                        })
                                      }
                                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-l-lg border text-[11px] font-semibold transition cursor-pointer ${
                                        copiedKey === key
                                          ? 'bg-emerald-600 text-white border-emerald-600'
                                          : 'bg-slate-50 hover:bg-emerald-50 text-slate-600 hover:text-emerald-700 border-slate-200'
                                      }`}
                                      title={`Salin (${copyMode === 'all' ? 'Semuanya' : copyMode === 'arabic' ? 'Hanya Arabic' : 'Artinya Saja'})`}
                                    >
                                      {copiedKey === key ? <Check size={12} /> : <Copy size={12} />}
                                      <span>{copiedKey === key ? 'Tersalin' : 'Copy'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setOpenCopyMenuKey((prev) => (prev === key ? null : key))}
                                      className="inline-flex items-center justify-center px-1.5 py-1 rounded-r-lg border border-l-0 border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-500 transition cursor-pointer"
                                      title="Pilih mode salin"
                                    >
                                      <ChevronDown size={12} />
                                    </button>
                                    {openCopyMenuKey === key && (
                                      <div className="absolute right-0 top-full mt-1.5 w-44 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-30 text-xs">
                                        {[
                                          { id: 'all' as const, label: 'Semuanya (Default)' },
                                          { id: 'arabic' as const, label: 'Hanya Arabic' },
                                          { id: 'translation' as const, label: 'Artinya Saja' },
                                        ].map((opt) => (
                                          <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() =>
                                              handleCopyDalil(
                                                key,
                                                {
                                                  arabic: item.kutipan_arab,
                                                  translation: item.terjemahan,
                                                  reference: refText,
                                                  brosurTitle: brosurText,
                                                },
                                                opt.id
                                              )
                                            }
                                            className={`w-full text-left px-3 py-1.5 hover:bg-emerald-50 hover:text-emerald-700 flex items-center justify-between cursor-pointer ${
                                              copyMode === opt.id ? 'font-bold text-emerald-700 bg-emerald-50/50' : 'text-slate-700'
                                            }`}
                                          >
                                            <span>{opt.label}</span>
                                            {copyMode === opt.id && <Check size={12} />}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                );
                              })()}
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
                      );
                    })}
                  </div>
                )}

                {/* Pagination */}
                {payload?.pagination?.totalPages > 1 && (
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
                      Halaman {payload.pagination.page} / {payload.pagination.totalPages} ({payload.pagination.total} hadits)
                    </span>
                    <button
                      type="button"
                      disabled={page >= payload.pagination.totalPages}
                      onClick={() => setPage((p) => p + 1)}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                    >
                      Berikutnya <ChevronRight size={14} />
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
