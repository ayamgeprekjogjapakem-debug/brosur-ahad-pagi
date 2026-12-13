'use client';

import React, { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowUpDown,
  BookOpen,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  FileText,
  List,
  Loader2,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  ScrollText,
  Search,
  Settings,
  X,
} from 'lucide-react';
import HeaderUserDropdown from '@/app/components/HeaderUserDropdown';
import { buildBrosurPublicHref } from '@/utils/temaSlugHelper';
import { fuzzyScoreText, isFuzzyWordMatch, normalizeFuzzyText } from '@/utils/fuzzySearch';
import { showSnackbar } from '@/utils/snackbar';

const MIN_QURAN_SIDEBAR_WIDTH = 240;
const MAX_QURAN_SIDEBAR_WIDTH = 420;
const DEFAULT_QURAN_SIDEBAR_WIDTH = 300;

function renderFuzzyHighlighted(text: string, query: string): React.ReactNode {
  const qNorm = normalizeFuzzyText(query);
  if (!text || !qNorm) return text;
  const queryWords = qNorm.split(' ').filter((w) => w.length >= 2);
  if (queryWords.length === 0) return text;

  const parts = text.split(/(\s+)/);
  return parts.map((part, idx) => {
    if (/^\s+$/.test(part)) return part;
    const isMatch = queryWords.some((qw) => isFuzzyWordMatch(qw, part));
    if (!isMatch) return part;
    return (
      <mark
        key={idx}
        className="bg-emerald-100/90 text-emerald-900 px-1 py-0.5 rounded font-medium"
      >
        {part}
      </mark>
    );
  });
}

export default function QuranPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payload, setPayload] = useState<any>(null);

  // null = Tampilan Grid Utama "THE QURAN" (seperti desain referensi), number = Tampilan Baca Surah + Sidebar Quran
  const [selectedSurahId, setSelectedSurahId] = useState<number | null>(null);
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('asc');

  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_QURAN_SIDEBAR_WIDTH);
  const [isResizing, setIsResizing] = useState(false);
  const [sidebarTab, setSidebarTab] = useState<'surah' | 'verse' | 'juz'>('surah');
  const [readerView, setReaderView] = useState<'verse' | 'reading'>('verse');
  const [verseJumpSearch, setVerseJumpSearch] = useState('');
  const [pendingScrollAyat, setPendingScrollAyat] = useState<number | null>(null);
  const [highlightedAyat, setHighlightedAyat] = useState<number | null>(null);
  const [showLatin, setShowLatin] = useState(false);
  const [isScrolledDown, setIsScrolledDown] = useState(false);
  const [scrollRatio, setScrollRatio] = useState(0);
  const readerScrollRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Settings Drawer (Arabic & Terjemahan)
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsTab, setSettingsTab] = useState<'arabic' | 'translation'>('arabic');
  const [arabicFontStyle, setArabicFontStyle] = useState<'amiri' | 'traditional' | 'serif'>('amiri');
  const [arabicFontLevel, setArabicFontLevel] = useState<number>(4);
  const [showArabic, setShowArabic] = useState<boolean>(true);
  const [translationFontLevel, setTranslationFontLevel] = useState<number>(3);
  const [showTranslation, setShowTranslation] = useState<boolean>(true);
  const [showWordByWord, setShowWordByWord] = useState<boolean>(false);
  const [showWordTranslit, setShowWordTranslit] = useState<boolean>(true);
  const [wordByWordMap, setWordByWordMap] = useState<
    Record<number, Array<{ position: number; arab: string; transliteration: string; translation: string }>>
  >({});
  const [loadingWords, setLoadingWords] = useState<boolean>(false);

  // Popup Preview Note Brosur sebelum navigasi & Catatan Kaki Kemenag
  const [activeNotePopup, setActiveNotePopup] = useState<{ note: any; ayatLabel: string } | null>(null);
  const [kemenagFootnotesMap, setKemenagFootnotesMap] = useState<
    Record<number, { text: string; refs: Array<{ id: string; num: string }> }>
  >({});
  const [footnoteTextCache, setFootnoteTextCache] = useState<Record<string, string>>({});
  const [activeFootnotePopup, setActiveFootnotePopup] = useState<{
    id: string;
    num: string;
    ayatLabel: string;
    loading: boolean;
    text: string;
  } | null>(null);

  const [quranViewMode, setQuranViewMode] = useState<'complete' | 'brosur_only'>('complete');
  const [onlyCitedSurahs, setOnlyCitedSurahs] = useState(false);
  const [surahSearch, setSurahSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [page, setPage] = useState(1);

  const [copyMode, setCopyMode] = useState<'all' | 'arabic' | 'translation'>('all');
  const [openCopyMenuKey, setOpenCopyMenuKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    try {
      const savedWidth = parseInt(localStorage.getItem('quran_sidebar_width') || '', 10);
      if (!Number.isNaN(savedWidth)) {
        setSidebarWidth(
          Math.min(MAX_QURAN_SIDEBAR_WIDTH, Math.max(MIN_QURAN_SIDEBAR_WIDTH, savedWidth))
        );
      }
      if (window.innerWidth < 1024) setIsSidebarOpen(false);
      const savedSettings = localStorage.getItem('quran_reader_settings');
      if (savedSettings) {
        try {
          const parsed = JSON.parse(savedSettings);
          if (parsed.arabicFontStyle) setArabicFontStyle(parsed.arabicFontStyle);
          if (typeof parsed.arabicFontLevel === 'number') setArabicFontLevel(parsed.arabicFontLevel);
          if (typeof parsed.showArabic === 'boolean') setShowArabic(parsed.showArabic);
          if (typeof parsed.translationFontLevel === 'number') setTranslationFontLevel(parsed.translationFontLevel);
          if (typeof parsed.showTranslation === 'boolean') setShowTranslation(parsed.showTranslation);
          if (typeof parsed.showLatin === 'boolean') setShowLatin(parsed.showLatin);
          if (typeof parsed.showWordByWord === 'boolean') setShowWordByWord(parsed.showWordByWord);
          if (typeof parsed.showWordTranslit === 'boolean') setShowWordTranslit(parsed.showWordTranslit);
        } catch {}
      }
      const sp = new URLSearchParams(window.location.search);
      const s = parseInt(sp.get('surah') || '', 10);
      if (!isNaN(s) && s >= 1 && s <= 114) {
        setSelectedSurahId(s);
      }
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(
        'quran_reader_settings',
        JSON.stringify({
          arabicFontStyle,
          arabicFontLevel,
          showArabic,
          translationFontLevel,
          showTranslation,
          showLatin,
          showWordByWord,
          showWordTranslit,
        })
      );
    } catch {}
  }, [arabicFontStyle, arabicFontLevel, showArabic, translationFontLevel, showTranslation, showLatin, showWordByWord, showWordTranslit]);

  const arabicFontPx = 18 + arabicFontLevel * 3;
  const translationFontPx = 11 + translationFontLevel * 1.5;
  const arabicFontFamilyCss =
    arabicFontStyle === 'amiri'
      ? "var(--font-amiri), 'Amiri', serif"
      : arabicFontStyle === 'traditional'
        ? "var(--font-scheherazade), var(--font-amiri), serif"
        : "var(--font-trad-arabic), var(--font-amiri), serif";

  const handleResetReaderSettings = () => {
    setArabicFontStyle('amiri');
    setArabicFontLevel(4);
    setShowArabic(true);
    setTranslationFontLevel(3);
    setShowTranslation(true);
    setShowLatin(false);
    showSnackbar({
      title: 'Pengaturan Direset',
      message: 'Tampilan Arabic & Terjemahan dikembalikan ke default.',
      variant: 'info',
      durationMs: 2500,
    });
  };

  useEffect(() => {
    if (pendingScrollAyat === null || loading) return;
    const target = pendingScrollAyat;
    const t = setTimeout(() => {
      const el = document.getElementById(`ayat-${target}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        setHighlightedAyat(target);
        setPendingScrollAyat(null);
        setTimeout(() => {
          setHighlightedAyat((prev) => (prev === target ? null : prev));
        }, 2200);
      }
    }, 80);
    return () => clearTimeout(t);
  }, [pendingScrollAyat, loading, payload?.ayats]);

  useEffect(() => {
    if (!isResizing) return;
    const handleMouseMove = (e: MouseEvent) => {
      const clamped = Math.min(MAX_QURAN_SIDEBAR_WIDTH, Math.max(MIN_QURAN_SIDEBAR_WIDTH, e.clientX));
      setSidebarWidth(clamped);
    };
    const handleMouseUp = () => {
      setIsResizing(false);
      localStorage.setItem('quran_sidebar_width', String(sidebarWidth));
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing, sidebarWidth]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 260);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchQuranDetail = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      qs.set('page', String(page));
      qs.set('limit', '50');
      qs.set('surah_id', String(selectedSurahId || 1));
      qs.set('mode', quranViewMode);
      if (debouncedSearch) qs.set('search', debouncedSearch);

      const res = await fetch(`/api/hadist/kitab/al-quran?${qs.toString()}`);
      const json = await res.json();
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || "Gagal memuat data Al-Qur'an");
      }
      setPayload(json);
    } catch (err: any) {
      setError(err?.message || "Terjadi kesalahan saat memuat Al-Qur'an");
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, selectedSurahId, quranViewMode]);

  useEffect(() => {
    fetchQuranDetail();
  }, [fetchQuranDetail]);

  useEffect(() => {
    if (!selectedSurahId) {
      setKemenagFootnotesMap({});
      return;
    }
    let active = true;
    fetch(`/api/quran/footnotes?surah_id=${selectedSurahId}`)
      .then((r) => r.json())
      .then((json) => {
        if (active && json?.success && json?.verses) {
          setKemenagFootnotesMap(json.verses);
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [selectedSurahId]);

  useEffect(() => {
    if (!selectedSurahId || !showWordByWord) return;
    let active = true;
    setLoadingWords(true);
    fetch(`/api/quran/words?surah_id=${selectedSurahId}&page=${page}&per_page=50`)
      .then((r) => r.json())
      .then((json) => {
        if (active && json?.success && json?.words) {
          setWordByWordMap(json.words);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingWords(false);
      });
    return () => {
      active = false;
    };
  }, [selectedSurahId, page, showWordByWord]);

  const handleOpenFootnote = async (fnId: string, fnNum: string, ayatLabel: string) => {
    const cached = footnoteTextCache[fnId];
    if (cached) {
      setActiveFootnotePopup({ id: fnId, num: fnNum, ayatLabel, loading: false, text: cached });
      return;
    }
    setActiveFootnotePopup({ id: fnId, num: fnNum, ayatLabel, loading: true, text: '' });
    try {
      const res = await fetch(`/api/quran/footnotes?footnote_id=${encodeURIComponent(fnId)}`);
      const json = await res.json();
      const text = json?.text || 'Catatan kaki tidak ditemukan.';
      setFootnoteTextCache((prev) => ({ ...prev, [fnId]: text }));
      setActiveFootnotePopup((prev) =>
        prev && prev.id === fnId ? { ...prev, loading: false, text } : prev
      );
    } catch {
      setActiveFootnotePopup((prev) =>
        prev && prev.id === fnId
          ? { ...prev, loading: false, text: 'Gagal memuat catatan kaki Kemenag.' }
          : prev
      );
    }
  };

  const renderTranslationWithFootnotes = (
    fallbackText: string,
    ayatNum: number,
    ayatLabel: string
  ): React.ReactNode => {
    const fnData = kemenagFootnotesMap[ayatNum];
    if (!fnData || !fnData.text) {
      return renderFuzzyHighlighted(fallbackText, debouncedSearch);
    }
    const tokens = fnData.text.split(/(\[\[fn:\d+:\d+\]\])/g);
    return tokens.map((tok, i) => {
      const m = tok.match(/^\[\[fn:(\d+):(\d+)\]\]$/);
      if (!m) {
        return <React.Fragment key={i}>{renderFuzzyHighlighted(tok, debouncedSearch)}</React.Fragment>;
      }
      const fnId = m[1];
      const fnNum = m[2];
      return (
        <sup key={i} className="ml-0.5 mr-0.5">
          <button
            type="button"
            onClick={() => handleOpenFootnote(fnId, fnNum, ayatLabel)}
            className="inline-flex items-center justify-center min-w-[16px] h-4 px-1 text-[10px] font-bold text-sky-700 bg-sky-50 hover:bg-sky-100 border border-sky-200/80 rounded cursor-pointer align-super transition"
            title={`Lihat Catatan Kaki Kemenag #${fnNum}`}
          >
            {fnNum}
          </button>
        </sup>
      );
    });
  };

  const filteredSurahs = useMemo(() => {
    const list: any[] = Array.isArray(payload?.surahs) ? payload.surahs : [];
    const q = surahSearch.trim();
    const base = onlyCitedSurahs
      ? list.filter((s) => (s.brosur_ref_count || 0) > 0)
      : [...list];

    if (!q) {
      return base.sort((a, b) => (sortOrder === 'asc' ? a.id - b.id : b.id - a.id));
    }

    return base
      .map((s) => ({
        surah: s,
        score: fuzzyScoreText(q, [String(s.id), s.nama_latin, s.arti]),
      }))
      .filter((item) => item.score > 0)
      .sort((a, b) => b.score - a.score || (sortOrder === 'asc' ? a.surah.id - b.surah.id : b.surah.id - a.surah.id))
      .map((item) => item.surah);
  }, [payload?.surahs, onlyCitedSurahs, surahSearch, sortOrder]);

  const totalAyatInSurah = Number(payload?.activeSurah?.jumlah_ayat || 0);
  const verseNumbers = useMemo(() => {
    const arr = Array.from({ length: totalAyatInSurah }, (_, i) => i + 1);
    const q = verseJumpSearch.trim();
    return q ? arr.filter((n) => String(n).includes(q)) : arr;
  }, [totalAyatInSurah, verseJumpSearch]);

  const handleSelectSurah = (id: number | null) => {
    setSelectedSurahId(id);
    setPage(1);
    setSearchInput('');
    setDebouncedSearch('');
    if (id !== null && window.innerWidth < 1024) setIsSidebarOpen(false);
    try {
      const url = new URL(window.location.href);
      if (id === null) url.searchParams.delete('surah');
      else url.searchParams.set('surah', String(id));
      window.history.replaceState({}, '', url.toString());
    } catch {}
  };

  const handleCopyAyat = async (
    itemKey: string,
    data: {
      arabic?: string | null;
      translation?: string | null;
      reference?: string | null;
    },
    modeOverride?: 'all' | 'arabic' | 'translation'
  ) => {
    const activeMode = modeOverride || copyMode;
    if (modeOverride) setCopyMode(modeOverride);
    setOpenCopyMenuKey(null);

    const arab = (data.arabic || '').trim();
    const terj = (data.translation || '').trim();
    const ref = (data.reference || '').trim();

    const parts: string[] = [];
    if (activeMode === 'arabic') {
      if (arab) parts.push(arab);
    } else if (activeMode === 'translation') {
      if (terj) parts.push(terj);
    } else {
      if (arab) parts.push(arab);
      if (terj) parts.push(terj);
      if (ref) parts.push(`Sumber: ${ref}`);
    }

    const finalText = `${parts.join('\n\n')}\n\n- Pustaka MTA`;
    try {
      await navigator.clipboard.writeText(finalText);
      setCopiedKey(itemKey);
      showSnackbar({
        title: 'Ayat Tersalin',
        message: `${data.reference || 'Al-Qur\'an'} (${activeMode === 'all' ? 'Semuanya' : activeMode === 'arabic' ? 'Hanya Arabic' : 'Artinya Saja'}) — Pustaka MTA`,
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

  // =========================================================================
  // MODE 1: TAMPILAN LANDING GRID "THE QURAN" (DEFAULT)
  // =========================================================================
  if (selectedSurahId === null) {
    return (
      <div className="min-h-screen bg-[#f2f6fa] font-sans text-slate-800 selection:bg-emerald-200 flex flex-col">
        {/* Top Brand Header (Logo Pustaka MTA) */}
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
          <div className="flex items-center gap-2">
            <HeaderUserDropdown />
          </div>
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
              <button
                type="button"
                className="pb-2.5 border-b-2 border-slate-900 text-slate-900 cursor-pointer"
              >
                Surah
              </button>
              <Link
                href="/quran/juz"
                className="pb-2.5 border-b-2 border-transparent text-slate-500 hover:text-slate-800 transition"
              >
                Juz
              </Link>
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
                  value={surahSearch}
                  onChange={(e) => setSurahSearch(e.target.value)}
                  placeholder="Cari surah (fuzzy)..."
                  className="pl-7 pr-6 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500/20 w-44 sm:w-52"
                />
                {surahSearch && (
                  <button
                    type="button"
                    onClick={() => setSurahSearch('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setOnlyCitedSurahs((v) => !v)}
                className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg border transition cursor-pointer ${
                  onlyCitedSurahs
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {onlyCitedSurahs ? 'Ada Note Brosur ✓' : 'Hanya Note Brosur'}
              </button>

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

          {/* 3-Column Surah Card Grid */}
          {loading && !payload ? (
            <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
              <Loader2 className="animate-spin text-emerald-600" size={28} />
              <span className="text-xs font-medium">Memuat 114 Surah...</span>
            </div>
          ) : error && !payload ? (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-6 text-center text-rose-700 text-sm">
              {error}
            </div>
          ) : filteredSurahs.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              Surah tidak ditemukan untuk kata kunci &quot;{surahSearch}&quot;.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {filteredSurahs.map((s) => {
                const refCount = s.brosur_ref_count || 0;
                return (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleSelectSurah(s.id)}
                    className="group bg-white border border-slate-200/80 hover:border-emerald-300 rounded-xl px-4 py-3.5 transition-all shadow-2xs hover:shadow-sm flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-slate-100 group-hover:bg-emerald-50 flex items-center justify-center rotate-45 shrink-0 transition-colors">
                        <span className="-rotate-45 text-xs font-bold text-slate-700 group-hover:text-emerald-700">
                          {s.id}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 group-hover:text-emerald-700 truncate transition-colors">
                          {s.nama_latin}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate mt-0.5">
                          {s.arti}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0 flex flex-col items-end">
                      {s.nama_arab && (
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
                          {s.jumlah_ayat} Ayat
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </main>
      </div>
    );
  }

  // =========================================================================
  // MODE 2: HALAMAN BACA SURAH + SIDEBAR QURAN KHUSUS (QURAN.COM STYLE)
  // =========================================================================
  const JUZ_FIRST_SURAH: Array<{ juz: number; surah: number; label: string }> = [
    { juz: 1, surah: 1, label: 'Al-Fatihah 1' },
    { juz: 2, surah: 2, label: 'Al-Baqarah 142' },
    { juz: 3, surah: 2, label: 'Al-Baqarah 253' },
    { juz: 4, surah: 3, label: "Ali 'Imran 93" },
    { juz: 5, surah: 4, label: 'An-Nisa 24' },
    { juz: 6, surah: 4, label: 'An-Nisa 148' },
    { juz: 7, surah: 5, label: "Al-Ma'idah 82" },
    { juz: 8, surah: 6, label: "Al-An'am 111" },
    { juz: 9, surah: 7, label: "Al-A'raf 88" },
    { juz: 10, surah: 8, label: 'Al-Anfal 41' },
    { juz: 11, surah: 9, label: 'At-Taubah 93' },
    { juz: 12, surah: 11, label: 'Hud 6' },
    { juz: 13, surah: 12, label: 'Yusuf 53' },
    { juz: 14, surah: 15, label: 'Al-Hijr 1' },
    { juz: 15, surah: 17, label: 'Al-Isra 1' },
    { juz: 16, surah: 18, label: 'Al-Kahf 75' },
    { juz: 17, surah: 21, label: 'Al-Anbiya 1' },
    { juz: 18, surah: 23, label: "Al-Mu'minun 1" },
    { juz: 19, surah: 25, label: 'Al-Furqan 21' },
    { juz: 20, surah: 27, label: 'An-Naml 56' },
    { juz: 21, surah: 29, label: "Al-'Ankabut 46" },
    { juz: 22, surah: 33, label: 'Al-Ahzab 31' },
    { juz: 23, surah: 36, label: 'Yasin 28' },
    { juz: 24, surah: 39, label: 'Az-Zumar 32' },
    { juz: 25, surah: 41, label: 'Fussilat 47' },
    { juz: 26, surah: 46, label: 'Al-Ahqaf 1' },
    { juz: 27, surah: 51, label: 'Adz-Dzariyat 31' },
    { juz: 28, surah: 58, label: 'Al-Mujadilah 1' },
    { juz: 29, surah: 67, label: 'Al-Mulk 1' },
    { juz: 30, surah: 78, label: "An-Naba' 1" },
  ];

  return (
    <div className="flex h-screen bg-white font-sans selection:bg-emerald-200 overflow-hidden">
      {/* Mobile Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/25 backdrop-blur-[1px] z-40 lg:hidden"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR AL-QUR'AN KHUSUS (STYLE QURAN.COM) */}
      <aside
        style={{ '--quran-sidebar-w': `${sidebarWidth}px` } as React.CSSProperties}
        className={`fixed inset-y-0 left-0 z-50 lg:relative ${
          isResizing ? '' : 'transition-all duration-300 ease-in-out'
        } bg-white border-r border-slate-200/80 flex flex-col shrink-0 overflow-hidden ${
          isSidebarOpen
            ? 'w-[280px] sm:w-[300px] lg:w-[var(--quran-sidebar-w)] translate-x-0'
            : 'w-0 -translate-x-full lg:translate-x-0 lg:w-0 lg:border-r-0'
        }`}
      >
        {isSidebarOpen && (
          <div
            onMouseDown={(e) => {
              e.preventDefault();
              setIsResizing(true);
            }}
            onDoubleClick={() => {
              setSidebarWidth(DEFAULT_QURAN_SIDEBAR_WIDTH);
              localStorage.setItem('quran_sidebar_width', String(DEFAULT_QURAN_SIDEBAR_WIDTH));
            }}
            title="Geser untuk atur lebar sidebar (min 240px, max 420px). Klik ganda untuk reset."
            className={`hidden lg:block absolute top-0 right-0 w-1.5 h-full cursor-col-resize z-40 transition-colors ${
              isResizing ? 'bg-emerald-500/70' : 'hover:bg-emerald-400/50'
            }`}
          />
        )}

        {/* Sidebar Top Row: Surah Title + Tabs + Close */}
        <div className="px-3.5 pt-3.5 pb-2.5 border-b border-slate-100 space-y-3 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => handleSelectSurah(null)}
              className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900 hover:text-emerald-700 transition truncate cursor-pointer"
              title="Kembali ke daftar 114 Surah"
            >
              <span>
                {selectedSurahId}. {payload?.activeSurah?.nama_latin || `Surah ${selectedSurahId}`}
              </span>
              <ChevronUp size={14} className="text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => setIsSidebarOpen(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
              title="Tutup Sidebar"
            >
              <X size={15} />
            </button>
          </div>

          {/* Segmented Pill: Surah | Ayat | Juz */}
          <div className="flex items-center bg-slate-100/90 p-1 rounded-full text-xs font-semibold">
            {(
              [
                { id: 'surah', label: 'Surah' },
                { id: 'verse', label: 'Verse' },
                { id: 'juz', label: 'Juz' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSidebarTab(tab.id)}
                className={`flex-1 py-1.5 rounded-full transition cursor-pointer ${
                  sidebarTab === tab.id
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Sidebar Search & Filter */}
        <div className="px-3.5 py-2.5 space-y-2 shrink-0">
          {sidebarTab === 'surah' && (
            <>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
                <input
                  type="text"
                  value={surahSearch}
                  onChange={(e) => setSurahSearch(e.target.value)}
                  placeholder="Cari Surah..."
                  className="w-full pl-8 pr-7 py-2 text-xs bg-slate-100/80 border border-transparent focus:border-slate-200 focus:bg-white rounded-lg focus:outline-none transition"
                />
                {surahSearch && (
                  <button
                    type="button"
                    onClick={() => setSurahSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X size={12} />
                  </button>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[11px] text-slate-400">
                  {filteredSurahs.length} Surah
                </span>
                <button
                  type="button"
                  onClick={() => setOnlyCitedSurahs((v) => !v)}
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border transition cursor-pointer ${
                    onlyCitedSurahs
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-500 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {onlyCitedSurahs ? 'Ada Note Brosur ✓' : 'Hanya Note Brosur'}
                </button>
              </div>
            </>
          )}

          {sidebarTab === 'verse' && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={13} />
              <input
                type="text"
                value={verseJumpSearch}
                onChange={(e) => setVerseJumpSearch(e.target.value)}
                placeholder={`Cari verse (1–${totalAyatInSurah || '...'})...`}
                className="w-full pl-8 pr-7 py-2 text-xs bg-slate-100/80 border border-transparent focus:border-slate-200 focus:bg-white rounded-lg focus:outline-none transition"
              />
              {verseJumpSearch && (
                <button
                  type="button"
                  onClick={() => setVerseJumpSearch('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Sidebar Scrollable List */}
        <div className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-0.5 custom-scrollbar">
          {sidebarTab === 'surah' ? (
            filteredSurahs.map((s) => {
              const isActive = s.id === selectedSurahId;
              const refCount = s.brosur_ref_count || 0;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSelectSurah(s.id)}
                  className={`w-full text-left px-3 py-2 rounded-xl transition flex items-center justify-between gap-2 cursor-pointer ${
                    isActive
                      ? 'bg-slate-100 text-slate-950 font-semibold'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-6 text-xs font-medium text-slate-400 shrink-0">
                      {s.id}
                    </span>
                    <span className="text-[13px] truncate">{s.nama_latin}</span>
                  </div>
                  {refCount > 0 && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 shrink-0">
                      {refCount}
                    </span>
                  )}
                </button>
              );
            })
          ) : sidebarTab === 'verse' ? (
            <div className="grid grid-cols-12 gap-1.5 h-full">
              {/* Kolom Kiri: Pilih Surah */}
              <div className="col-span-7 overflow-y-auto pr-1 space-y-0.5 border-r border-slate-100 custom-scrollbar">
                {(Array.isArray(payload?.surahs) ? payload.surahs : []).map((s: any) => {
                  const isActive = s.id === selectedSurahId;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedSurahId(s.id);
                        setPage(1);
                        setVerseJumpSearch('');
                      }}
                      className={`w-full text-left px-2 py-1.5 rounded-lg text-xs transition flex items-center gap-2 cursor-pointer ${
                        isActive
                          ? 'bg-slate-100 text-slate-950 font-semibold'
                          : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="w-5 text-[11px] text-slate-400 shrink-0">{s.id}</span>
                      <span className="truncate">{s.nama_latin}</span>
                    </button>
                  );
                })}
              </div>

              {/* Kolom Kanan: Daftar Verse 1..N */}
              <div className="col-span-5 overflow-y-auto pl-1 space-y-0.5 custom-scrollbar">
                {verseNumbers.map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => {
                      const targetPage = Math.ceil(num / 50);
                      if (quranViewMode !== 'complete') setQuranViewMode('complete');
                      if (debouncedSearch) {
                        setSearchInput('');
                        setDebouncedSearch('');
                      }
                      if (targetPage !== page) setPage(targetPage);
                      setPendingScrollAyat(num);
                      if (window.innerWidth < 1024) setIsSidebarOpen(false);
                    }}
                    className={`w-full text-center py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      highlightedAyat === num
                        ? 'bg-emerald-600 text-white font-bold'
                        : 'text-slate-600 hover:bg-emerald-50 hover:text-emerald-800'
                    }`}
                  >
                    {num}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            JUZ_FIRST_SURAH.map((j) => (
              <button
                key={j.juz}
                type="button"
                onClick={() => handleSelectSurah(j.surah)}
                className="w-full text-left px-3 py-2 rounded-xl text-[13px] text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition flex items-center justify-between cursor-pointer"
              >
                <span className="font-medium">Juz {j.juz}</span>
                <span className="text-[11px] text-slate-400 truncate">{j.label}</span>
              </button>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="p-3 border-t border-slate-100 bg-white shrink-0">
          <button
            type="button"
            onClick={() => handleSelectSurah(null)}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/40 transition cursor-pointer"
          >
            <ArrowLeft size={14} />
            <span>Semua 114 Surah</span>
          </button>
        </div>
      </aside>

      {/* MAIN READING AREA */}
      <main className="flex-1 flex flex-col min-w-0 bg-white">
        {/* HEADER #1: Top Brand Header (muncul di atas, tersembunyi saat scroll ke bawah) */}
        <div
          className={`border-b border-slate-200/80 bg-white px-4 sm:px-6 flex items-center justify-between shrink-0 overflow-hidden transition-all duration-200 ${
            isScrolledDown ? 'h-0 opacity-0 border-b-0 pointer-events-none' : 'h-14 opacity-100'
          }`}
        >
          <Link
            href="/"
            className="flex items-center gap-2.5 group"
            title="Ke Halaman Utama (/)"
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

          <div className="flex items-center gap-2">
            <HeaderUserDropdown />
            <button
              type="button"
              onClick={() => searchInputRef.current?.focus()}
              className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-600 flex items-center justify-center transition cursor-pointer"
              title="Cari Ayat (Fuzzy)"
            >
              <Search size={16} />
            </button>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className="w-9 h-9 rounded-full hover:bg-slate-100 text-slate-600 flex items-center justify-center transition cursor-pointer"
              title="Pengaturan Tampilan Arabic & Terjemahan"
            >
              <Settings size={16} />
            </button>
          </div>
        </div>

        {/* HEADER #2: Reading Sub-Header (selalu terlihat & aktif saat scroll ke bawah) */}
        <header
          className={`h-13 border-b border-slate-200/80 flex items-center justify-between px-4 sm:px-6 bg-white/95 backdrop-blur-md shrink-0 relative transition-shadow ${
            isScrolledDown ? 'shadow-sm' : ''
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {isScrolledDown && (
              <Link
                href="/"
                className="relative w-7 h-7 rounded-lg overflow-hidden border border-slate-200 bg-white p-1 shrink-0 hover:border-emerald-300 transition"
                title="Ke Pustaka Utama (/)"
              >
                <Image
                  src="/images/logo_pustaka.png"
                  alt="Pustaka MTA"
                  fill
                  sizes="28px"
                  className="object-contain"
                />
              </Link>
            )}
            <button
              type="button"
              onClick={() => setIsSidebarOpen((prev) => !prev)}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-800 hover:text-emerald-700 transition cursor-pointer truncate"
              title={isSidebarOpen ? 'Sembunyikan Sidebar' : 'Buka Sidebar Surah'}
            >
              {!isSidebarOpen && <PanelLeftOpen size={16} className="text-slate-500 shrink-0" />}
              <span className="truncate">
                {selectedSurahId}. {payload?.activeSurah?.nama_latin || `Surah ${selectedSurahId}`}
              </span>
              <ChevronDown size={14} className="text-slate-400 shrink-0" />
            </button>
          </div>

          <div className="hidden md:flex items-center gap-2 text-xs text-slate-500 font-medium">
            <BookOpen size={14} className="text-slate-400" />
            <span>
              {payload?.activeSurah?.arti} • {totalAyatInSurah} Ayat •{' '}
              <strong className="text-emerald-700">
                {payload?.stats?.activeSurahCitations || 0} Note Brosur
              </strong>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex items-center bg-slate-100/90 p-0.5 rounded-full text-xs font-semibold">
              <button
                type="button"
                onClick={() => setReaderView((v) => (v === 'verse' ? 'reading' : 'verse'))}
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full transition cursor-pointer ${
                  readerView === 'verse'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
                title="Ganti mode Per Ayat / Mushaf"
              >
                <List size={13} />
                <span>{readerView === 'verse' ? 'Per Ayat' : 'Mushaf'}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsTab('arabic');
                  setIsSettingsOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-slate-600 hover:text-emerald-700 transition cursor-pointer"
                title="Pengaturan Arabic"
              >
                <span>Arabic</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSettingsTab('translation');
                  setIsSettingsOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-slate-600 hover:text-emerald-700 transition cursor-pointer"
                title="Pengaturan Terjemahan"
              >
                <span>Terjemahan</span>
              </button>
            </div>
            <button
              type="button"
              onClick={() => setIsSettingsOpen(true)}
              className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
                isScrolledDown
                  ? 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
              title="Pengaturan Tampilan Arabic & Terjemahan"
              aria-label="Pengaturan Arabic dan Terjemahan"
            >
              <Settings size={15} />
            </button>
          </div>

          {/* Progress bar tipis di bawah header (mengikuti scroll & halaman) */}
          <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-100">
            <div
              className="h-full bg-emerald-600 transition-all duration-150"
              style={{
                width: `${Math.min(
                  100,
                  Math.max(
                    0,
                    Math.round(
                      (((payload?.pagination?.page || 1) - 1 + scrollRatio) /
                        Math.max(1, payload?.pagination?.totalPages || 1)) *
                        100
                    )
                  )
                )}%`,
              }}
            />
          </div>
        </header>

        <div
          ref={readerScrollRef}
          onScroll={(e) => {
            const el = e.currentTarget;
            const top = el.scrollTop;
            const maxScroll = Math.max(1, el.scrollHeight - el.clientHeight);
            setScrollRatio(Math.min(1, Math.max(0, top / maxScroll)));
            if (top > 120 && !isScrolledDown) setIsScrolledDown(true);
            else if (top <= 120 && isScrolledDown) setIsScrolledDown(false);
          }}
          className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 custom-scrollbar bg-white relative"
        >
          <div className="max-w-3xl mx-auto space-y-6 pb-24">
            {/* Centered Pill + Fuzzy Search Bar + Filter */}
            <div className="space-y-3">
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-slate-200 bg-white text-xs text-slate-600 font-medium shadow-2xs">
                  Terjemahan: <strong className="text-slate-800">Kemenag RI</strong> • Pustaka MTA
                </span>

                <button
                  type="button"
                  onClick={() => {
                    setQuranViewMode((m) => (m === 'complete' ? 'brosur_only' : 'complete'));
                    setPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold transition cursor-pointer ${
                    quranViewMode === 'brosur_only'
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {quranViewMode === 'brosur_only' ? 'Ada Note Brosur ✓' : 'Filter: Ada Note Brosur'}
                </button>

                <button
                  type="button"
                  onClick={() => setShowLatin((v) => !v)}
                  className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold transition cursor-pointer ${
                    showLatin
                      ? 'bg-slate-800 text-white border-slate-800'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {showLatin ? 'Latin: Aktif' : 'Tampilkan Latin'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = !showWordByWord;
                    setShowWordByWord(next);
                    showSnackbar({
                      title: next ? 'Mode Ayat Per Kata Aktif' : 'Mode Ayat Per Kata Nonaktif',
                      message: next ? 'Menampilkan arti & transliterasi per kata Arab.' : 'Kembali ke tampilan ayat standar.',
                      variant: 'info',
                      durationMs: 2500,
                    });
                  }}
                  className={`px-3.5 py-1.5 rounded-full border text-xs font-semibold transition cursor-pointer ${
                    showWordByWord
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {showWordByWord ? 'Per Kata: Aktif ✓' : 'Ayat Per Kata'}
                </button>
              </div>

              <div className="relative max-w-xl mx-auto">
                <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={14} />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Cari per kata (fuzzy, misal: sholat sabar / romadhon / rizki)..."
                  className="w-full pl-9 pr-20 py-2 text-xs bg-slate-50/80 border border-slate-200/80 rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20"
                />
                <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5">
                  {debouncedSearch && (
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                      Fuzzy
                    </span>
                  )}
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => setSearchInput('')}
                      className="text-slate-400 hover:text-slate-600 cursor-pointer"
                    >
                      <X size={13} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {loading ? (
              <div className="py-16 flex justify-center">
                <Loader2 className="animate-spin text-emerald-600" size={26} />
              </div>
            ) : !Array.isArray(payload?.ayats) || payload.ayats.length === 0 ? (
              <div className="border border-slate-200/80 rounded-2xl p-10 text-center text-xs text-slate-500">
                {quranViewMode === 'brosur_only'
                  ? 'Belum ada catatan brosur pada surah ini. Nonaktifkan filter untuk membaca seluruh ayat.'
                  : 'Ayat tidak ditemukan untuk kata kunci tersebut.'}
              </div>
            ) : readerView === 'reading' ? (
              /* MODE MUSHAF / READING */
              <div className="py-4 px-2 sm:px-6 border-t border-slate-100">
                <p
                  dir="rtl"
                  style={{
                    fontSize: `${arabicFontPx}px`,
                    lineHeight: 2.3,
                    fontFamily: arabicFontFamilyCss,
                  }}
                  className="text-right text-slate-900"
                >
                  {payload.ayats.map((ayat: any) => (
                    <span key={ayat.id || ayat.nomor_ayat} id={`ayat-${ayat.nomor_ayat}`}>
                      {ayat.teks_arab}{' '}
                      <span className="inline-flex items-center justify-center text-sm font-sans text-emerald-700 mx-1 px-1.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200/70 align-middle">
                        {ayat.nomor_ayat}
                      </span>{' '}
                    </span>
                  ))}
                </p>
              </div>
            ) : (
              /* MODE VERSE BY VERSE (CLEAN DIVIDER STYLE LIKE QURAN.COM) */
              <div className="divide-y divide-slate-100">
                {payload.ayats.map((ayat: any) => {
                  const notes: any[] = Array.isArray(ayat.brosur_notes)
                    ? ayat.brosur_notes
                    : [];
                  const key = `quran-${ayat.id || ayat.nomor_ayat}`;
                  const surahLabel = `${payload?.activeSurah?.nama_latin || `Surah ${selectedSurahId}`} : ${ayat.nomor_ayat}`;

                  return (
                    <div
                      key={ayat.id || ayat.nomor_ayat}
                      id={`ayat-${ayat.nomor_ayat}`}
                      className={`py-6 space-y-4 transition-colors rounded-xl ${
                        highlightedAyat === Number(ayat.nomor_ayat)
                          ? 'bg-emerald-50/70 px-3 -mx-3 ring-1 ring-emerald-300'
                          : ''
                      }`}
                    >
                      {/* Verse Top Action Row */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <span className="text-xs font-semibold text-slate-500">
                            {selectedSurahId}:{ayat.nomor_ayat}
                          </span>
                          {notes.length > 0 && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 bg-amber-50 border border-amber-200/70 px-2 py-0.5 rounded-full">
                              <ScrollText size={11} />
                              {notes.length} Note Brosur
                            </span>
                          )}
                        </div>

                        <div className="relative inline-flex items-center">
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyAyat(key, {
                                arabic: ayat.teks_arab,
                                translation: ayat.teks_indonesia,
                                reference: `QS. ${surahLabel}`,
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-l-lg border text-[11px] font-semibold transition cursor-pointer ${
                              copiedKey === key
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-800 border-slate-200'
                            }`}
                            title={`Salin (${copyMode === 'all' ? 'Semuanya' : copyMode === 'arabic' ? 'Hanya Arabic' : 'Artinya Saja'})`}
                          >
                            {copiedKey === key ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedKey === key ? 'Tersalin' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setOpenCopyMenuKey((prev) => (prev === key ? null : key))}
                            className="inline-flex items-center justify-center px-1.5 py-1 rounded-r-lg border border-l-0 border-slate-200 bg-white hover:bg-slate-50 text-slate-500 transition cursor-pointer"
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
                                    handleCopyAyat(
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
                      </div>

                      {/* Arabic Text (atau Word-by-Word Per Kata jika aktif) */}
                      {showArabic && ayat.teks_arab && (
                        showWordByWord && Array.isArray(wordByWordMap[Number(ayat.nomor_ayat)]) && wordByWordMap[Number(ayat.nomor_ayat)].length > 0 ? (
                          <div className="flex flex-wrap flex-row-reverse gap-2.5 pt-1">
                            {wordByWordMap[Number(ayat.nomor_ayat)].map((w) => (
                              <div
                                key={`${ayat.nomor_ayat}-${w.position}`}
                                className="px-3 py-2 rounded-xl bg-slate-50/90 hover:bg-emerald-50/60 border border-slate-200/70 hover:border-emerald-200 transition text-center min-w-[76px] max-w-[160px]"
                              >
                                <p
                                  dir="rtl"
                                  style={{
                                    fontSize: `${Math.max(18, arabicFontPx - 2)}px`,
                                    lineHeight: 1.9,
                                    fontFamily: arabicFontFamilyCss,
                                  }}
                                  className="text-slate-900"
                                >
                                  {w.arab}
                                </p>
                                {showWordTranslit && w.transliteration && (
                                  <p className="text-[10px] italic text-emerald-700 mt-0.5 truncate">
                                    {w.transliteration}
                                  </p>
                                )}
                                {w.translation && (
                                  <p className="text-[11px] text-slate-600 font-medium leading-snug mt-0.5">
                                    {w.translation}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div>
                            {showWordByWord && loadingWords && (
                              <p className="text-[11px] text-emerald-700 mb-1 flex items-center justify-end gap-1.5">
                                <Loader2 size={11} className="animate-spin" />
                                <span>Memuat arti per kata...</span>
                              </p>
                            )}
                            <p
                              dir="rtl"
                              style={{
                                fontSize: `${arabicFontPx}px`,
                                lineHeight: 2.15,
                                fontFamily: arabicFontFamilyCss,
                              }}
                              className="text-right text-slate-900"
                            >
                              {ayat.teks_arab}
                            </p>
                          </div>
                        )
                      )}

                      {/* Optional Latin */}
                      {showLatin && ayat.teks_latin && (
                        <p className="text-xs italic text-emerald-700/90 leading-relaxed">
                          {renderFuzzyHighlighted(ayat.teks_latin, debouncedSearch)}
                        </p>
                      )}

                      {/* Indonesian Translation + Catatan Kaki Kemenag */}
                      {showTranslation && ayat.teks_indonesia && (
                        <p
                          style={{ fontSize: `${translationFontPx}px` }}
                          className="text-slate-700 leading-relaxed"
                        >
                          {renderTranslationWithFootnotes(
                            ayat.teks_indonesia,
                            Number(ayat.nomor_ayat),
                            `QS. ${payload?.activeSurah?.nama_latin || selectedSurahId}:${ayat.nomor_ayat}`
                          )}
                        </p>
                      )}

                      {/* Brosur Notes -> klik buka popup konfirmasi & pratinjau dulu */}
                      {notes.length > 0 && (
                        <div className="pt-2 flex flex-wrap items-center gap-2">
                          <span className="text-[11px] font-semibold text-slate-400">
                            Note Brosur:
                          </span>
                          {notes.map((n: any, idx: number) => (
                            <button
                              key={n.id || idx}
                              type="button"
                              onClick={() =>
                                setActiveNotePopup({
                                  note: n,
                                  ayatLabel: `QS. ${payload?.activeSurah?.nama_latin || selectedSurahId}:${ayat.nomor_ayat}`,
                                })
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50/60 hover:bg-emerald-100/70 border border-emerald-200/70 text-[11px] font-semibold text-emerald-900 transition cursor-pointer"
                            >
                              <span className="truncate max-w-[220px]">
                                {n.brosur?.judul || 'Brosur Ahad Pagi'}
                              </span>
                              {n.brosur?.tahun && (
                                <span className="text-emerald-700 font-normal">
                                  ({n.brosur.tahun})
                                </span>
                              )}
                              <ChevronRight size={12} className="text-emerald-700 shrink-0" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {payload?.pagination?.totalPages > 1 && (
              <div className="flex items-center justify-between pt-4 border-t border-slate-100">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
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
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 disabled:opacity-40 hover:bg-slate-50 cursor-pointer"
                >
                  Berikutnya <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* DRAWER PENGATURAN ARABIC & TERJEMAHAN */}
      {isSettingsOpen && (
        <div className="fixed inset-0 z-[70] flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/30 backdrop-blur-[1px]"
            onClick={() => setIsSettingsOpen(false)}
          />
          <div className="relative w-full max-w-sm bg-white h-full shadow-2xl border-l border-slate-200 flex flex-col z-10">
            {/* Tabs Header */}
            <div className="px-4 pt-3 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-5 text-sm font-semibold">
                <button
                  type="button"
                  onClick={() => setSettingsTab('arabic')}
                  className={`pb-3 border-b-2 transition cursor-pointer ${
                    settingsTab === 'arabic'
                      ? 'border-emerald-700 text-emerald-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Arabic
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsTab('translation')}
                  className={`pb-3 border-b-2 transition cursor-pointer ${
                    settingsTab === 'translation'
                      ? 'border-emerald-700 text-emerald-700'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Terjemahan
                </button>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer mb-2"
              >
                <X size={16} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Preview Box */}
              <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 space-y-3">
                <p className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Preview
                </p>
                {showArabic && (
                  <p
                    dir="rtl"
                    style={{
                      fontSize: `${arabicFontPx}px`,
                      lineHeight: 2,
                      fontFamily: arabicFontFamilyCss,
                    }}
                    className="text-right text-slate-900"
                  >
                    بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيْمِ
                  </p>
                )}
                {showTranslation && (
                  <p
                    style={{ fontSize: `${translationFontPx}px` }}
                    className="text-slate-700 leading-relaxed"
                  >
                    Dengan nama Allah Yang Maha Pengasih, Maha Penyayang.
                  </p>
                )}
              </div>

              {settingsTab === 'arabic' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Tampilkan Teks Arab</span>
                    <button
                      type="button"
                      onClick={() => setShowArabic((v) => !v)}
                      className={`w-10 h-6 rounded-full transition p-0.5 cursor-pointer ${
                        showArabic ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          showArabic ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-700">Gaya Font Arab</span>
                    <select
                      value={arabicFontStyle}
                      onChange={(e) => setArabicFontStyle(e.target.value as any)}
                      className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-xl focus:outline-none cursor-pointer"
                    >
                      <option value="amiri">Amiri (Uthmani)</option>
                      <option value="traditional">Traditional Arabic (Scheherazade)</option>
                      <option value="serif">Noto Naskh Arabic</option>
                    </select>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Ukuran Font Arab</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setArabicFontLevel((v) => Math.max(1, v - 1))}
                        disabled={arabicFontLevel <= 1}
                        className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="text-xs font-bold text-slate-800 w-5 text-center">
                        {arabicFontLevel}
                      </span>
                      <button
                        type="button"
                        onClick={() => setArabicFontLevel((v) => Math.min(7, v + 1))}
                        disabled={arabicFontLevel >= 7}
                        className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Tampilkan Arti Per Kata</span>
                    <button
                      type="button"
                      onClick={() => setShowWordByWord((v) => !v)}
                      className={`w-10 h-6 rounded-full transition p-0.5 cursor-pointer ${
                        showWordByWord ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          showWordByWord ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {showWordByWord && (
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700">Transliterasi Per Kata</span>
                      <button
                        type="button"
                        onClick={() => setShowWordTranslit((v) => !v)}
                        className={`w-10 h-6 rounded-full transition p-0.5 cursor-pointer ${
                          showWordTranslit ? 'bg-emerald-600' : 'bg-slate-300'
                        }`}
                      >
                        <div
                          className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                            showWordTranslit ? 'translate-x-4' : 'translate-x-0'
                          }`}
                        />
                      </button>
                    </div>
                  )}

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Tampilkan Terjemahan</span>
                    <button
                      type="button"
                      onClick={() => setShowTranslation((v) => !v)}
                      className={`w-10 h-6 rounded-full transition p-0.5 cursor-pointer ${
                        showTranslation ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          showTranslation ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Tampilkan Transliterasi Latin</span>
                    <button
                      type="button"
                      onClick={() => setShowLatin((v) => !v)}
                      className={`w-10 h-6 rounded-full transition p-0.5 cursor-pointer ${
                        showLatin ? 'bg-emerald-600' : 'bg-slate-300'
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          showLatin ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700">Ukuran Font Terjemahan</span>
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setTranslationFontLevel((v) => Math.max(1, v - 1))}
                        disabled={translationFontLevel <= 1}
                        className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Minus size={14} />
                      </button>
                      <span className="text-xs font-bold text-slate-800 w-5 text-center">
                        {translationFontLevel}
                      </span>
                      <button
                        type="button"
                        onClick={() => setTranslationFontLevel((v) => Math.min(7, v + 1))}
                        disabled={translationFontLevel >= 7}
                        className="w-8 h-8 rounded-lg border border-slate-200 flex items-center justify-center text-slate-600 hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Reset & Done */}
            <div className="p-4 border-t border-slate-200 flex items-center justify-between">
              <button
                type="button"
                onClick={handleResetReaderSettings}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-3 py-2 cursor-pointer"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                className="px-5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}

      {/* POPUP KONFIRMASI & PRATINJAU NOTE BROSUR */}
      {activeNotePopup && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setActiveNotePopup(null)}
          />
          <div className="relative bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 z-10">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200/70 px-2.5 py-0.5 rounded-full">
                  <ScrollText size={11} />
                  Note Brosur • {activeNotePopup.ayatLabel}
                </span>
                <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-2">
                  {activeNotePopup.note?.brosur?.judul || 'Brosur Ahad Pagi MTA'}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {activeNotePopup.note?.brosur?.tahun
                    ? `Tahun ${activeNotePopup.note.brosur.tahun}`
                    : 'Arsip Brosur'}
                  {activeNotePopup.note?.kelompok_hadist?.nama_kelompok
                    ? ` • Tema: ${activeNotePopup.note.kelompok_hadist.nama_kelompok}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveNotePopup(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {(activeNotePopup.note?.catatan || activeNotePopup.note?.terjemahan_brosur) && (
              <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-1.5 max-h-52 overflow-y-auto">
                {activeNotePopup.note?.catatan && (
                  <p className="text-xs font-medium text-slate-700 leading-relaxed">
                    {activeNotePopup.note.catatan}
                  </p>
                )}
                {activeNotePopup.note?.terjemahan_brosur && (
                  <p className="text-xs text-slate-500 leading-relaxed">
                    &ldquo;{activeNotePopup.note.terjemahan_brosur}&rdquo;
                  </p>
                )}
              </div>
            )}

            <p className="text-xs text-slate-500">
              Apakah Anda ingin membuka naskah lengkap brosur ini?
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveNotePopup(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 transition cursor-pointer"
              >
                Tidak, Tetap di Sini
              </button>
              <Link
                href={buildBrosurPublicHref(activeNotePopup.note?.brosur)}
                onClick={() => setActiveNotePopup(null)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold transition"
              >
                <span>Menuju Brosur</span>
                <ExternalLink size={13} />
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* POPUP CATATAN KAKI KEMENAG */}
      {activeFootnotePopup && (
        <div className="fixed inset-0 z-[85] flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-900/40 backdrop-blur-[2px]"
            onClick={() => setActiveFootnotePopup(null)}
          />
          <div className="relative bg-white border border-slate-200 rounded-2xl shadow-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 z-10">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold text-sky-800 bg-sky-50 border border-sky-200/70 px-2.5 py-0.5 rounded-full">
                  Catatan Kaki Kemenag #{activeFootnotePopup.num}
                </span>
                <h3 className="text-base font-bold text-slate-900 mt-2">
                  {activeFootnotePopup.ayatLabel}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveFootnotePopup(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-4 min-h-[72px] flex items-center">
              {activeFootnotePopup.loading ? (
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <Loader2 className="animate-spin text-sky-600" size={16} />
                  <span>Memuat catatan kaki Kemenag...</span>
                </div>
              ) : (
                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {activeFootnotePopup.text}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setActiveFootnotePopup(null)}
                className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold transition cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
