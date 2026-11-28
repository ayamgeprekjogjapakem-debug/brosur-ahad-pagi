'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { createClient } from '@/utils/supabase/client';
import {
  Search, BookOpen, Layers, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight, ChevronDown,
  Eye, X, Loader2, Edit2, Save, History, CheckCircle2, Clock,
  List, FolderTree, BookMarked, Download, RefreshCw, Trash2, Tags, FileText, ArrowUpRight
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

interface HadistEditLog {
  id: string;
  hadist_id: string;
  hadist_title: string;
  rawi_kitab: string;
  editor_name: string;
  editor_email: string;
  field_changes: string;
  created_at: string;
}

interface KelompokOption {
  id: string;
  nama_kelompok: string;
  warna_badge?: string | null;
}

interface RawiOption {
  id: string;
  nama_rawi: string;
  kategori_rawi?: string | null;
}

interface SahabatOption {
  id: string;
  nama: string;
  riwayat: number;
  itemIds: string[];
}

function normalizeRawiBaseName(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+(ra\.?|r\.a\.?|radhiyallahu\s+anh\w*)$/i, '')
    .trim();
}

const BADGE_STYLE_MAP: Record<string, string> = {
  emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  blue: 'bg-blue-50 text-blue-700 border-blue-200',
  amber: 'bg-amber-50 text-amber-800 border-amber-200',
  purple: 'bg-purple-50 text-purple-700 border-purple-200',
  rose: 'bg-rose-50 text-rose-700 border-rose-200',
  indigo: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  teal: 'bg-teal-50 text-teal-700 border-teal-200',
  slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

function getThemeBadgeClass(color?: string | null): string {
  return BADGE_STYLE_MAP[color || ''] || 'bg-slate-100 text-slate-700 border-slate-200';
}

/** Menghasilkan daftar nomor halaman + ellipsis agar kontrol pagination tetap ringkas. */
function getPaginationRange(currentPage: number, totalPages: number): (number | 'ellipsis')[] {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: (number | 'ellipsis')[] = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);

  if (left > 2) pages.push('ellipsis');
  for (let p = left; p <= right; p++) {
    pages.push(p);
  }
  if (right < totalPages - 1) pages.push('ellipsis');
  pages.push(totalPages);
  return pages;
}

interface PaginationBarProps {
  currentPage: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  unitLabel: string;
  pageSizeOptions?: number[];
  onPageChange: (page: number) => void;
  onPageSizeChange?: (size: number) => void;
  compact?: boolean;
}

function PaginationBar({
  currentPage,
  totalPages,
  totalItems,
  pageSize,
  unitLabel,
  pageSizeOptions,
  onPageChange,
  onPageSizeChange,
  compact = false,
}: PaginationBarProps) {
  const safePage = Math.min(Math.max(1, currentPage), Math.max(1, totalPages));
  const start = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalItems);
  const pageNumbers = getPaginationRange(safePage, totalPages);

  return (
    <div
      className={`${
        compact ? 'px-4 py-2.5' : 'px-4 py-3.5'
      } bg-zinc-50/80 border-t border-zinc-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-zinc-500`}
    >
      <div className="flex flex-wrap items-center gap-2.5">
        <span>
          Menampilkan <strong className="text-zinc-800">{start}–{end}</strong> dari{' '}
          <strong className="text-zinc-800">{totalItems}</strong> {unitLabel}
        </span>
        {pageSizeOptions && onPageSizeChange && (
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="bg-white border border-zinc-200 rounded-lg px-2 py-1 text-xs font-semibold text-zinc-700 cursor-pointer focus:outline-none focus:border-emerald-500"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt >= 9999 ? 'Semua' : `${opt} / hal`}
              </option>
            ))}
          </select>
        )}
      </div>

      {totalPages > 1 && (
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => onPageChange(1)}
            disabled={safePage <= 1}
            title="Halaman Pertama"
            className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 transition cursor-pointer"
          >
            <ChevronsLeft size={14} />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(Math.max(1, safePage - 1))}
            disabled={safePage <= 1}
            className="px-2 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
          >
            <ChevronLeft size={14} />
            <span className="hidden sm:inline">Prev</span>
          </button>

          {pageNumbers.map((p, idx) =>
            p === 'ellipsis' ? (
              <span key={`el-${idx}`} className="px-1.5 text-zinc-400 select-none">
                &hellip;
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                className={`min-w-[30px] h-[30px] px-2 rounded-lg text-xs font-bold border transition cursor-pointer ${
                  p === safePage
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-2xs'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                {p}
              </button>
            )
          )}

          <button
            type="button"
            onClick={() => onPageChange(Math.min(totalPages, safePage + 1))}
            disabled={safePage >= totalPages}
            className="px-2 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight size={14} />
          </button>
          <button
            type="button"
            onClick={() => onPageChange(totalPages)}
            disabled={safePage >= totalPages}
            title="Halaman Terakhir"
            className="p-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 disabled:opacity-40 transition cursor-pointer"
          >
            <ChevronsRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}

function AdminHadistBrosurContent() {
  const [hadistItems, setHadistItems] = useState<any[]>([]);
  const [kelompokList, setKelompokList] = useState<KelompokOption[]>([]);
  const [rawiMasterList, setRawiMasterList] = useState<RawiOption[]>([]);
  const [sahabatMasterList, setSahabatMasterList] = useState<SahabatOption[]>([]);
  const [availableYears, setAvailableYears] = useState<number[]>([]);
  const [brosurList, setBrosurList] = useState<{ id: string; judul: string; tahun: number; slug?: string }[]>([]);
  const [loading, setLoading] = useState(true);

  const searchParams = useSearchParams();

  // Mode Tampilan: 'grouped_theme' (per Kelompok Tema) | 'grouped_kitab' (per Kitab) | 'table' (Tabel Penuh)
  const [viewMode, setViewMode] = useState<'grouped_theme' | 'grouped_kitab' | 'table'>('grouped_theme');
  const [collapsedGroups, setCollapsedGroups] = useState<Set<string>>(new Set());

  // Filters
  const [itemSearch, setItemSearch] = useState('');
  const [filterSumberJenis, setFilterSumberJenis] = useState<'all' | 'hadist' | 'quran'>('all');
  const [filterKelompokId, setFilterKelompokId] = useState<string>('all');
  const [filterRawiItem, setFilterRawiItem] = useState<string>('all');
  const [filterPerawi, setFilterPerawi] = useState<string>('all');
  const [filterSahabat, setFilterSahabat] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<'all' | 'terverifikasi' | 'mentah'>('all');
  const [filterTahun, setFilterTahun] = useState<string>('all');
  const [filterBrosurId, setFilterBrosurId] = useState<string>('all');

  // Pagination (untuk mode Tabel Penuh & Mode Dikelompokkan)
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(15);
  const [groupListPage, setGroupListPage] = useState(1);
  const [groupsPerPage, setGroupsPerPage] = useState(5);
  const [groupPages, setGroupPages] = useState<Record<string, number>>({});
  const [groupItemsPerPage, setGroupItemsPerPage] = useState(10);

  // Modals & Audit Log
  const [viewItem, setViewItem] = useState<any>(null);
  const [editingItem, setEditingItem] = useState<any>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showLogSidebar, setShowLogSidebar] = useState(false);
  const [editLogs, setEditLogs] = useState<HadistEditLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Form Edit States
  const [formKelompokId, setFormKelompokId] = useState('');
  const [formArab, setFormArab] = useState('');
  const [formTerjemahan, setFormTerjemahan] = useState('');
  const [formRawiKitab, setFormRawiKitab] = useState('');
  const [formRawiTeratas, setFormRawiTeratas] = useState('');
  const [formNoHadist, setFormNoHadist] = useState('');
  const [formPerawiSumber, setFormPerawiSumber] = useState('');
  const [formJuz, setFormJuz] = useState('');
  const [formHalaman, setFormHalaman] = useState('');
  const [formCatatan, setFormCatatan] = useState('');
  const [formStatus, setFormStatus] = useState('terverifikasi');

  const supabase = createClient();

  useEffect(() => {
    const pBrosur = searchParams.get('brosur_id');
    const pTahun = searchParams.get('tahun');
    const pKelompok = searchParams.get('kelompok_id');
    const pKitab = searchParams.get('kitab');
    const pPerawi = searchParams.get('perawi');
    const pSahabat = searchParams.get('sahabat');
    if (pBrosur) setFilterBrosurId(pBrosur);
    if (pTahun) setFilterTahun(pTahun);
    if (pKelompok) setFilterKelompokId(pKelompok);
    if (pKitab) setFilterRawiItem(pKitab);
    if (pPerawi) setFilterPerawi(pPerawi);
    if (pSahabat) setFilterSahabat(pSahabat);
  }, [searchParams]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  // Load Master Options: Kelompok Tema, Master Perawi, Sahabat, Tahun, & Brosur
  useEffect(() => {
    const fetchOptions = async () => {
      try {
        const [kelompokRes, rawiRes, sahabatRes, brosurPages] = await Promise.all([
          fetch('/api/hadist/kelompok', { cache: 'no-store' }).then(r => r.json()).catch(() => ({ kelompok: [] })),
          fetch('/api/hadist/rawi', { cache: 'no-store' }).then(r => r.json()).catch(() => ({ rawi: [] })),
          fetch('/api/hadist/sahabat', { cache: 'no-store' }).then(r => r.json()).catch(() => ({ sahabat: [] })),
          (async () => {
            const all: any[] = [];
            let from = 0;
            while (true) {
              const { data } = await supabase
                .from('brosur')
                .select('id, judul, tahun, slug')
                .order('tahun', { ascending: false })
                .order('judul', { ascending: true })
                .range(from, from + 999);
              if (!data || data.length === 0) break;
              all.push(...data);
              if (data.length < 1000) break;
              from += 1000;
            }
            return all;
          })(),
        ]);

        if (Array.isArray(kelompokRes?.kelompok)) {
          setKelompokList(kelompokRes.kelompok);
        }
        if (Array.isArray(rawiRes?.rawi)) {
          setRawiMasterList(
            rawiRes.rawi.filter((rw: any) => rw.kategori_rawi !== 'mukharij')
          );
        }
        if (Array.isArray(sahabatRes?.sahabat)) {
          setSahabatMasterList(
            sahabatRes.sahabat.map((s: any) => ({
              id: s.id,
              nama: s.nama,
              riwayat: s.riwayat || 0,
              itemIds: Array.isArray(s.items) ? s.items.map((it: any) => it.id).filter(Boolean) : [],
            }))
          );
        }
        setBrosurList(brosurPages);
        const years = Array.from(new Set(brosurPages.map((b: any) => b.tahun).filter(Boolean))).sort((a, b) => b - a);
        setAvailableYears(years);
      } catch (e) {
        console.error('Error fetching options:', e);
      }
    };

    fetchOptions();
    fetchLogs();
  }, []);

  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const res = await fetch('/api/hadist/logs?limit=30', { cache: 'no-store' });
      const data = await res.json();
      if (data.logs) setEditLogs(data.logs);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingLogs(false);
    }
  };

  const fetchHadistItems = async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      if (filterTahun !== 'all') queryParams.set('tahun', filterTahun);
      if (filterBrosurId !== 'all') queryParams.set('brosur_id', filterBrosurId);

      const qs = queryParams.toString();
      const res = await fetch(`/api/hadist/items${qs ? `?${qs}` : ''}`, { cache: 'no-store' });
      const data = await res.json();
      if (res.ok) setHadistItems(data.items || []);
    } catch (e) {
      console.error('Error fetching hadist items:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHadistItems();
  }, [filterTahun, filterBrosurId]);

  useEffect(() => {
    setCurrentPage(1);
    setGroupListPage(1);
    setGroupPages({});
  }, [
    itemSearch,
    filterSumberJenis,
    filterKelompokId,
    filterRawiItem,
    filterPerawi,
    filterSahabat,
    filterStatus,
    filterTahun,
    filterBrosurId,
    viewMode,
    itemsPerPage,
    groupsPerPage,
    groupItemsPerPage,
  ]);

  // Daftar Kitab dinamis dari data yang dimuat (disertai jumlah dalil)
  const availableRawiOptions = useMemo(() => {
    const counts = new Map<string, { name: string; count: number }>();
    hadistItems.forEach(it => {
      const raw = (it.rawi_kitab || '').trim();
      if (!raw) return;
      const key = raw.toLowerCase();
      const prev = counts.get(key);
      if (prev) {
        prev.count++;
      } else {
        counts.set(key, { name: raw, count: 1 });
      }
    });
    return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.name.localeCompare(b.name));
  }, [hadistItems]);

  // Daftar Perawi dinamis (dari master_rawi non-mukharij + kolom rawi_teratas pada hadist_brosur)
  const availablePerawiOptions = useMemo(() => {
    const candidates = new Map<string, { value: string; label: string; category?: string }>();

    rawiMasterList.forEach(rw => {
      const nama = (rw.nama_rawi || '').trim();
      const base = normalizeRawiBaseName(nama);
      if (!base) return;
      if (!candidates.has(base)) {
        candidates.set(base, {
          value: nama,
          label: nama,
          category: rw.kategori_rawi || undefined,
        });
      }
    });

    hadistItems.forEach(it => {
      const rt = (it.rawi_teratas || '').trim();
      const base = normalizeRawiBaseName(rt);
      if (!base || base.length < 2) return;
      if (!candidates.has(base)) {
        candidates.set(base, {
          value: rt,
          label: rt,
        });
      }
    });

    const results: { value: string; label: string; category?: string; count: number }[] = [];
    candidates.forEach((cand, base) => {
      let count = 0;
      for (const it of hadistItems) {
        const rt = normalizeRawiBaseName(it.rawi_teratas || '');
        const ps = (it.perawi_sumber || '').toLowerCase();
        const tj = (it.terjemahan || '').toLowerCase();
        if (
          (rt && (rt === base || rt.includes(base) || base.includes(rt))) ||
          ps.includes(base) ||
          tj.includes(base)
        ) {
          count++;
        }
      }
      if (count > 0) {
        results.push({ ...cand, count });
      }
    });

    return results.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [hadistItems, rawiMasterList]);

  // Peta ID dalil per Sahabat dari /api/hadist/sahabat
  const sahabatIdSetMap = useMemo(() => {
    const map = new Map<string, { nama: string; idSet: Set<string> }>();
    sahabatMasterList.forEach(s => {
      map.set(s.id, { nama: s.nama, idSet: new Set(s.itemIds) });
    });
    return map;
  }, [sahabatMasterList]);

  // Daftar Sahabat aktif di dataset yang dimuat
  const availableSahabatOptions = useMemo(() => {
    const activeIds = new Set(hadistItems.map(it => it.id));
    if (sahabatMasterList.length > 0) {
      const opts: { value: string; label: string; count: number }[] = [];
      sahabatMasterList.forEach(s => {
        const matchedCount = s.itemIds.reduce((acc, id) => acc + (activeIds.has(id) ? 1 : 0), 0);
        if (matchedCount > 0) {
          opts.push({ value: s.id, label: s.nama, count: matchedCount });
        }
      });
      if (opts.length > 0) {
        return opts.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
      }
    }

    // Fallback jika endpoint sahabat kosong: ekstrak dari rawi_teratas non-Al-Qur'an
    const counts = new Map<string, { value: string; label: string; count: number }>();
    hadistItems.forEach(it => {
      const isQuran = it.sumber_jenis === 'quran' || (it.rawi_kitab || '').toLowerCase().includes('qur');
      if (isQuran) return;
      const rt = (it.rawi_teratas || '').trim();
      const base = normalizeRawiBaseName(rt);
      if (!base) return;
      const prev = counts.get(base);
      if (prev) prev.count++;
      else counts.set(base, { value: rt, label: rt, count: 1 });
    });
    return Array.from(counts.values()).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  }, [hadistItems, sahabatMasterList]);

  const filteredBrosurOptions = useMemo(() => {
    if (filterTahun === 'all') return brosurList;
    return brosurList.filter(b => b.tahun?.toString() === filterTahun);
  }, [brosurList, filterTahun]);

  // Filter lokal super responsif di atas seluruh data hasil jadi
  const filteredItems = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    const selectedPerawiBase = filterPerawi !== 'all' ? normalizeRawiBaseName(filterPerawi) : '';
    const selectedSahabatEntry = filterSahabat !== 'all' ? sahabatIdSetMap.get(filterSahabat) : null;
    const selectedSahabatFallbackBase = filterSahabat !== 'all' ? normalizeRawiBaseName(filterSahabat) : '';

    return hadistItems.filter(it => {
      const isQuran =
        it.sumber_jenis === 'quran' ||
        (it.rawi_kitab || '').toLowerCase().includes('qur');

      if (filterSumberJenis === 'quran' && !isQuran) return false;
      if (filterSumberJenis === 'hadist' && isQuran) return false;

      if (filterKelompokId === 'none' && it.kelompok_id) return false;
      if (filterKelompokId !== 'all' && filterKelompokId !== 'none' && it.kelompok_id !== filterKelompokId) {
        return false;
      }

      if (filterRawiItem !== 'all') {
        const rw = (it.rawi_kitab || '').trim().toLowerCase();
        if (rw !== filterRawiItem.trim().toLowerCase()) return false;
      }

      if (selectedPerawiBase) {
        const rt = normalizeRawiBaseName(it.rawi_teratas || '');
        const ps = (it.perawi_sumber || '').toLowerCase();
        const tj = (it.terjemahan || '').toLowerCase();
        const matchesPerawi =
          (rt && (rt === selectedPerawiBase || rt.includes(selectedPerawiBase) || selectedPerawiBase.includes(rt))) ||
          ps.includes(selectedPerawiBase) ||
          tj.includes(selectedPerawiBase);
        if (!matchesPerawi) return false;
      }

      if (filterSahabat !== 'all') {
        if (selectedSahabatEntry) {
          const baseNama = normalizeRawiBaseName(selectedSahabatEntry.nama);
          const rt = normalizeRawiBaseName(it.rawi_teratas || '');
          if (!selectedSahabatEntry.idSet.has(it.id) && !(rt && baseNama && rt.includes(baseNama))) {
            return false;
          }
        } else {
          const rt = normalizeRawiBaseName(it.rawi_teratas || '');
          if (!rt.includes(selectedSahabatFallbackBase)) return false;
        }
      }

      if (filterStatus !== 'all' && (it.status_hadist || 'terverifikasi') !== filterStatus) {
        return false;
      }

      if (q) {
        const hay = [
          it.kutipan_arab,
          it.terjemahan,
          it.rawi_kitab,
          it.perawi_sumber,
          it.rawi_teratas,
          it.catatan,
          it.kelompok_hadist?.nama_kelompok,
          it.brosur?.judul,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    hadistItems,
    itemSearch,
    filterSumberJenis,
    filterKelompokId,
    filterRawiItem,
    filterPerawi,
    filterSahabat,
    sahabatIdSetMap,
    filterStatus,
  ]);

  const hasActiveFilters =
    itemSearch.trim() !== '' ||
    filterSumberJenis !== 'all' ||
    filterKelompokId !== 'all' ||
    filterRawiItem !== 'all' ||
    filterPerawi !== 'all' ||
    filterSahabat !== 'all' ||
    filterStatus !== 'all' ||
    filterTahun !== 'all' ||
    filterBrosurId !== 'all';

  const resetAllFilters = () => {
    setItemSearch('');
    setFilterSumberJenis('all');
    setFilterKelompokId('all');
    setFilterRawiItem('all');
    setFilterPerawi('all');
    setFilterSahabat('all');
    setFilterStatus('all');
    setFilterTahun('all');
    setFilterBrosurId('all');
  };

  // Statistik dari dataset aktif (tahun/brosur)
  const stats = useMemo(() => {
    let quran = 0;
    let hadist = 0;
    let verified = 0;
    let categorized = 0;

    hadistItems.forEach(it => {
      const isQ = it.sumber_jenis === 'quran' || (it.rawi_kitab || '').toLowerCase().includes('qur');
      if (isQ) quran++;
      else hadist++;
      if ((it.status_hadist || 'terverifikasi') === 'terverifikasi') verified++;
      if (it.kelompok_id) categorized++;
    });

    return {
      total: hadistItems.length,
      quran,
      hadist,
      verified,
      categorized,
      uncategorized: hadistItems.length - categorized,
    };
  }, [hadistItems]);

  // Kelompokkan filteredItems berdasarkan Tema atau Kitab
  const groupedSections = useMemo(() => {
    if (viewMode === 'table') return [];

    const map = new Map<string, { key: string; title: string; badgeColor: string; items: any[] }>();

    for (const item of filteredItems) {
      let groupKey = '';
      let groupTitle = '';
      let badgeColor = 'slate';

      if (viewMode === 'grouped_theme') {
        if (item.kelompok_hadist?.id) {
          groupKey = item.kelompok_hadist.id;
          groupTitle = item.kelompok_hadist.nama_kelompok;
          badgeColor = item.kelompok_hadist.warna_badge || 'emerald';
        } else {
          groupKey = '__none__';
          groupTitle = 'Belum Dikelompokkan';
          badgeColor = 'amber';
        }
      } else {
        const isQuran = item.sumber_jenis === 'quran' || (item.rawi_kitab || '').toLowerCase().includes('qur');
        const kitabName = isQuran ? "Al-Qur'an" : (item.rawi_kitab || 'Sumber Tidak Dikenal').trim();
        groupKey = kitabName.toLowerCase();
        groupTitle = isQuran ? "Al-Qur'an Al-Karim" : `HR. ${kitabName}`;
        badgeColor = isQuran ? 'indigo' : 'emerald';
      }

      const existing = map.get(groupKey);
      if (existing) {
        existing.items.push(item);
      } else {
        map.set(groupKey, {
          key: groupKey,
          title: groupTitle,
          badgeColor,
          items: [item],
        });
      }
    }

    return Array.from(map.values()).sort((a, b) => {
      if (a.key === '__none__') return 1;
      if (b.key === '__none__') return -1;
      return b.items.length - a.items.length;
    });
  }, [filteredItems, viewMode]);

  const toggleGroup = (key: string) => {
    setCollapsedGroups(prev => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const setGroupPage = (key: string, page: number) => {
    setGroupPages(prev => ({ ...prev, [key]: page }));
  };

  // Pagination daftar kelompok (Mode Kelompok Tema / Kitab)
  const totalGroupPages = Math.max(1, Math.ceil(groupedSections.length / groupsPerPage));
  const safeGroupListPage = Math.min(groupListPage, totalGroupPages);
  const groupStartIndex = (safeGroupListPage - 1) * groupsPerPage;
  const paginatedGroups = groupedSections.slice(groupStartIndex, groupStartIndex + groupsPerPage);

  // Pagination untuk mode Tabel Penuh
  const totalPages = Math.max(1, Math.ceil(filteredItems.length / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * itemsPerPage;
  const paginatedItems = filteredItems.slice(startIndex, startIndex + itemsPerPage);

  // Quick update kelompok langsung dari baris tabel
  const handleQuickAssignTheme = async (item: any, newKelompokId: string) => {
    try {
      const payload = {
        id: item.id,
        kelompok_id: newKelompokId || null,
        kutipan_arab: item.kutipan_arab || '-',
        terjemahan: item.terjemahan || null,
        perawi_sumber: item.perawi_sumber || null,
        rawi_kitab: item.rawi_kitab || null,
        juz: item.juz || null,
        halaman: item.halaman || null,
        no_hadist: item.no_hadist || null,
        rawi_teratas: item.rawi_teratas || null,
        status_hadist: item.status_hadist || 'terverifikasi',
        catatan: item.catatan || null,
      };
      const res = await fetch('/api/hadist/items', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (res.ok && json.item) {
        setHadistItems(prev =>
          prev.map(row => (row.id === item.id ? { ...row, ...json.item } : row))
        );
        showToast('Kelompok tema dalil diperbarui.');
      }
    } catch (e) {
      console.error(e);
    }
  };

  // Open Edit Modal
  const openEditModal = (item: any) => {
    setEditingItem(item);
    setFormKelompokId(item.kelompok_id || '');
    setFormArab(item.kutipan_arab || '');
    setFormTerjemahan(item.terjemahan || '');
    setFormRawiKitab(item.rawi_kitab || '');
    setFormRawiTeratas(item.rawi_teratas || '');
    setFormNoHadist(item.no_hadist || '');
    setFormPerawiSumber(item.perawi_sumber || '');
    setFormJuz(item.juz || '');
    setFormHalaman(item.halaman || '');
    setFormCatatan(item.catatan || '');
    setFormStatus(item.status_hadist || 'terverifikasi');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingItem) return;
    setSavingEdit(true);

    try {
      const payload = {
        id: editingItem.id,
        kelompok_id: formKelompokId || null,
        kutipan_arab: formArab.trim() || '-',
        terjemahan: formTerjemahan.trim(),
        rawi_kitab: formRawiKitab.trim(),
        rawi_teratas: formRawiTeratas.trim(),
        no_hadist: formNoHadist.trim(),
        perawi_sumber: formPerawiSumber.trim(),
        juz: formJuz.trim(),
        halaman: formHalaman.trim(),
        catatan: formCatatan.trim(),
        status_hadist: formStatus,
      };

      const res = await fetch('/api/hadist/items', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const resJson = await res.json();
      if (!res.ok) {
        throw new Error(resJson.error || 'Gagal menyimpan dalil');
      }

      // Catat ke log audit
      const { data: { user } } = await supabase.auth.getUser();
      const editorEmail = user?.email || 'admin@brosur.mta';
      const editorName = user?.user_metadata?.name || editorEmail.split('@')[0];

      fetch('/api/hadist/logs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hadist_id: editingItem.id,
          hadist_title: editingItem.brosur?.judul || `Dalil ${formRawiKitab || ''}`,
          rawi_kitab: formRawiKitab || 'Hadist',
          editor_name: editorName,
          editor_email: editorEmail,
          field_changes: `Menyunting dalil & kelompok (${formRawiKitab} ${formNoHadist ? `No. ${formNoHadist}` : ''})`,
        }),
      }).catch(() => {});

      setHadistItems(prev =>
        prev.map(item => (item.id === editingItem.id ? { ...item, ...resJson.item } : item))
      );

      showToast('Perubahan dalil berhasil disimpan.');
      setEditingItem(null);
      fetchLogs();
    } catch (err: any) {
      alert(`Gagal menyimpan: ${err.message}`);
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteItem = async (item: any) => {
    if (!window.confirm('Hapus dalil ini dari database?')) return;
    try {
      setDeletingId(item.id);
      const res = await fetch(`/api/hadist/items?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const err = await res.json();
        alert('Gagal menghapus: ' + (err.error || 'Server error'));
      } else {
        setHadistItems(prev => prev.filter(row => row.id !== item.id));
        if (viewItem?.id === item.id) setViewItem(null);
        showToast('Dalil berhasil dihapus.');
      }
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    if (filteredItems.length === 0) return;
    const escapeCsv = (v: any) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = [
      'Jenis',
      'Kelompok Tema',
      'Kitab / Sumber',
      'Sitasi',
      'Perawi Sahabat',
      'Juz',
      'Halaman',
      'No Hadist',
      'Teks Arab',
      'Terjemahan',
      'Judul Brosur',
      'Tahun',
      'Status',
    ];
    const rows = filteredItems.map(it => {
      const isQuran = it.sumber_jenis === 'quran' || (it.rawi_kitab || '').toLowerCase().includes('qur');
      return [
        isQuran ? "Al-Qur'an" : 'Hadist',
        it.kelompok_hadist?.nama_kelompok || 'Belum Bertema',
        it.rawi_kitab || '',
        it.perawi_sumber || '',
        it.rawi_teratas || '',
        it.juz || '',
        it.halaman || '',
        it.no_hadist || '',
        it.kutipan_arab || '',
        it.terjemahan || '',
        it.brosur?.judul || '',
        it.brosur?.tahun || '',
        it.status_hadist || 'terverifikasi',
      ]
        .map(escapeCsv)
        .join(',');
    });
    const csv = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `hadist-brosur-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderRowsTable = (rows: any[], startNo = 0) => (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-xs">
        <thead>
          <tr className="bg-zinc-50 border-b border-zinc-200/80 text-[11px] font-bold text-zinc-500 uppercase tracking-wider">
            <th className="py-3 pl-4 pr-2 w-12 text-center">#</th>
            <th className="py-3 px-3 w-44">Referensi &amp; Takhrij</th>
            <th className="py-3 px-3">Teks Arab &amp; Terjemahan</th>
            <th className="py-3 px-3 w-48">Kelompok / Tema</th>
            <th className="py-3 px-3 w-44 hidden lg:table-cell">Brosur Asal</th>
            <th className="py-3 px-3 w-28 text-center">Status</th>
            <th className="py-3 pl-3 pr-4 w-28 text-right">Aksi</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-zinc-100 text-zinc-700 align-top">
          {rows.map((item, idx) => {
            const isQuran =
              item.sumber_jenis === 'quran' ||
              (item.rawi_kitab || '').toLowerCase().includes('qur');
            const refLabel = item.perawi_sumber
              ? item.perawi_sumber
              : isQuran
              ? `QS. ${item.nama_surat || "Al-Qur'an"} ${item.no_hadist || item.no_ayat || ''}`
              : `HR. ${item.rawi_kitab || 'Lainnya'}${item.no_hadist ? ` No. ${item.no_hadist}` : ''}`;

            const brosurUrl = item.brosur
              ? `/bap/${item.brosur.tahun || 2026}/${encodeURIComponent(item.brosur.slug || item.brosur.id)}`
              : null;

            return (
              <tr key={item.id} className="hover:bg-zinc-50/70 transition-colors">
                <td className="py-3.5 pl-4 pr-2 text-center font-mono text-[11px] text-zinc-400">
                  {startNo + idx + 1}
                </td>

                {/* Referensi & Takhrij */}
                <td className="py-3.5 px-3 space-y-1.5">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider ${
                      isQuran
                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                    }`}
                  >
                    {isQuran ? "Al-Qur'an" : item.rawi_kitab || 'Hadist'}
                  </span>
                  <p className="font-bold text-zinc-900 text-xs leading-snug">{refLabel}</p>
                  {item.rawi_teratas && (
                    <p className="text-[11px] text-zinc-500">Perawi: {item.rawi_teratas}</p>
                  )}
                  {(item.juz || item.halaman) && (
                    <p className="text-[10px] text-zinc-400 font-medium">
                      {item.juz ? `Juz ${item.juz}` : ''}
                      {item.juz && item.halaman ? ' • ' : ''}
                      {item.halaman ? `Hal. ${item.halaman}` : ''}
                    </p>
                  )}
                </td>

                {/* Teks Arab & Terjemahan */}
                <td className="py-3.5 px-3 max-w-xl space-y-1.5">
                  {item.kutipan_arab && item.kutipan_arab !== '-' && (
                    <p
                      className="text-zinc-900 text-base font-semibold leading-loose text-right"
                      style={{ fontFamily: "'Amiri', serif" }}
                      dir="rtl"
                    >
                      {item.kutipan_arab}
                    </p>
                  )}
                  {item.terjemahan ? (
                    <p className="text-xs text-zinc-600 leading-relaxed line-clamp-3">
                      &ldquo;{item.terjemahan}&rdquo;
                    </p>
                  ) : (
                    <span className="text-[11px] text-zinc-400 italic">(Tanpa terjemahan)</span>
                  )}
                  {item.brosur && (
                    <div className="lg:hidden pt-1">
                      <Link
                        href={brosurUrl || '#'}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:underline"
                      >
                        <FileText size={11} />
                        <span className="truncate max-w-[220px]">{item.brosur.judul}</span>
                      </Link>
                    </div>
                  )}
                </td>

                {/* Kelompok / Tema (Dropdown cepat langsung di tabel!) */}
                <td className="py-3.5 px-3">
                  {item.kelompok_hadist?.nama_kelompok ? (
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full font-bold text-[11px] border mb-1.5 ${getThemeBadgeClass(
                        item.kelompok_hadist.warna_badge
                      )}`}
                    >
                      {item.kelompok_hadist.nama_kelompok}
                    </span>
                  ) : (
                    <span className="inline-flex px-2 py-0.5 rounded-full font-semibold text-[10px] bg-amber-50 text-amber-700 border border-amber-200 mb-1.5">
                      Belum Bertema
                    </span>
                  )}
                  <select
                    value={item.kelompok_id || ''}
                    onChange={(e) => handleQuickAssignTheme(item, e.target.value)}
                    className="block w-full bg-white border border-zinc-200 rounded-lg px-2 py-1 text-[11px] text-zinc-600 focus:outline-none focus:border-emerald-500 cursor-pointer"
                    title="Ubah kelompok tema cepat"
                  >
                    <option value="">-- Tanpa Tema --</option>
                    {kelompokList.map(k => (
                      <option key={k.id} value={k.id}>
                        {k.nama_kelompok}
                      </option>
                    ))}
                  </select>
                </td>

                {/* Brosur Asal */}
                <td className="py-3.5 px-3 hidden lg:table-cell">
                  {item.brosur ? (
                    <div className="space-y-1">
                      <p className="font-semibold text-zinc-800 line-clamp-2 text-[11.5px] leading-snug">
                        {item.brosur.judul}
                      </p>
                      <div className="flex items-center gap-2 text-[10.5px] text-zinc-400">
                        <span>Tahun {item.brosur.tahun || '-'}</span>
                        {brosurUrl && (
                          <Link
                            href={brosurUrl}
                            className="inline-flex items-center gap-0.5 text-emerald-700 hover:underline font-bold"
                          >
                            Baca <ArrowUpRight size={11} />
                          </Link>
                        )}
                      </div>
                    </div>
                  ) : (
                    <span className="text-zinc-400 text-[11px]">Arsip Umum</span>
                  )}
                </td>

                {/* Status */}
                <td className="py-3.5 px-3 text-center">
                  {(item.status_hadist || 'terverifikasi') === 'terverifikasi' ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      <CheckCircle2 size={11} /> Terverifikasi
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                      <Clock size={11} /> Draft Mentah
                    </span>
                  )}
                </td>

                {/* Aksi */}
                <td className="py-3.5 pl-3 pr-4 text-right">
                  <div className="inline-flex items-center justify-end gap-1">
                    <button
                      type="button"
                      onClick={() => setViewItem(item)}
                      className="p-1.5 text-zinc-500 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg transition cursor-pointer"
                      title="Lihat Detail"
                    >
                      <Eye size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(item)}
                      className="p-1.5 text-zinc-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition cursor-pointer"
                      title="Edit Dalil & Kelompok"
                    >
                      <Edit2 size={15} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item)}
                      disabled={deletingId === item.id}
                      className="p-1.5 text-zinc-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer disabled:opacity-50"
                      title="Hapus Dalil"
                    >
                      {deletingId === item.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={15} />}
                    </button>
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <style dangerouslySetInnerHTML={{
        __html: `@import url('https://fonts.googleapis.com/css2?family=Amiri:wght@400;700&display=swap');`
      }} />

      <div className="max-w-7xl w-full mx-auto space-y-5 pb-16 font-sans">
        {/* Toast Notification */}
        {toastMessage && (
          <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-zinc-900 text-white px-4 py-3 rounded-2xl shadow-lg border border-zinc-800 max-w-md">
            <CheckCircle2 size={16} className="text-emerald-400 shrink-0" />
            <p className="text-xs font-semibold">{toastMessage}</p>
          </div>
        )}

        {/* Header + Statistik Hasil Jadi */}
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-5 space-y-4 shadow-2xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-1.5 text-emerald-700 text-xs font-bold mb-1">
                <BookMarked size={14} />
                <span>Hasil Jadi Ekstraksi &amp; Pengelompokan Dalil</span>
              </div>
              <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-zinc-900">
                Daftar Hadits &amp; Al-Qur&apos;an Terkelompok
              </h1>
              <p className="text-xs text-zinc-500 mt-0.5">
                Menampilkan hasil akhir dalil dari konsol pengolahan beserta pengelompokan tema, kitab perawi, dan brosur asalnya.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={filteredItems.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-50 disabled:opacity-50 transition cursor-pointer"
              >
                <Download size={14} />
                Export CSV
              </button>

              <button
                type="button"
                onClick={() => setShowLogSidebar(prev => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                  showLogSidebar
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : 'bg-white text-zinc-700 border-zinc-200 hover:bg-zinc-50'
                }`}
              >
                <History size={14} />
                Log Editor ({editLogs.length})
              </button>

              <button
                type="button"
                onClick={fetchHadistItems}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-zinc-900 text-white hover:bg-zinc-800 transition cursor-pointer"
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                Refresh
              </button>
            </div>
          </div>

          {/* 4 Kartu Statistik Interaktif */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => { setFilterSumberJenis('all'); setFilterKelompokId('all'); }}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                filterSumberJenis === 'all' && filterKelompokId === 'all'
                  ? 'bg-zinc-900 text-white border-zinc-900'
                  : 'bg-zinc-50/70 border-zinc-200/80 hover:bg-zinc-100/70'
              }`}
            >
              <div>
                <p className={`text-[11px] font-bold uppercase ${filterSumberJenis === 'all' && filterKelompokId === 'all' ? 'text-zinc-300' : 'text-zinc-500'}`}>
                  Total Dalil
                </p>
                <p className="text-2xl font-black mt-0.5">{loading ? '—' : stats.total}</p>
              </div>
              <Layers size={22} className={filterSumberJenis === 'all' && filterKelompokId === 'all' ? 'text-zinc-300' : 'text-zinc-400'} />
            </button>

            <button
              type="button"
              onClick={() => setFilterSumberJenis('hadist')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                filterSumberJenis === 'hadist'
                  ? 'bg-emerald-600 text-white border-emerald-600'
                  : 'bg-emerald-50/60 border-emerald-200/70 hover:bg-emerald-100/60'
              }`}
            >
              <div>
                <p className={`text-[11px] font-bold uppercase ${filterSumberJenis === 'hadist' ? 'text-emerald-100' : 'text-emerald-700'}`}>
                  Hadits (HR)
                </p>
                <p className={`text-2xl font-black mt-0.5 ${filterSumberJenis === 'hadist' ? 'text-white' : 'text-emerald-900'}`}>
                  {loading ? '—' : stats.hadist}
                </p>
              </div>
              <BookMarked size={22} className={filterSumberJenis === 'hadist' ? 'text-emerald-100' : 'text-emerald-600'} />
            </button>

            <button
              type="button"
              onClick={() => setFilterSumberJenis('quran')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                filterSumberJenis === 'quran'
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-indigo-50/60 border-indigo-200/70 hover:bg-indigo-100/60'
              }`}
            >
              <div>
                <p className={`text-[11px] font-bold uppercase ${filterSumberJenis === 'quran' ? 'text-indigo-100' : 'text-indigo-700'}`}>
                  Al-Qur&apos;an (QS)
                </p>
                <p className={`text-2xl font-black mt-0.5 ${filterSumberJenis === 'quran' ? 'text-white' : 'text-indigo-900'}`}>
                  {loading ? '—' : stats.quran}
                </p>
              </div>
              <BookOpen size={22} className={filterSumberJenis === 'quran' ? 'text-indigo-100' : 'text-indigo-600'} />
            </button>

            <button
              type="button"
              onClick={() => setFilterKelompokId(filterKelompokId === 'none' ? 'all' : 'none')}
              className={`p-3.5 rounded-xl border text-left transition cursor-pointer flex items-center justify-between ${
                filterKelompokId === 'none'
                  ? 'bg-amber-500 text-white border-amber-500'
                  : 'bg-amber-50/60 border-amber-200/70 hover:bg-amber-100/60'
              }`}
            >
              <div>
                <p className={`text-[11px] font-bold uppercase ${filterKelompokId === 'none' ? 'text-amber-100' : 'text-amber-700'}`}>
                  Sudah Bertema
                </p>
                <p className={`text-2xl font-black mt-0.5 ${filterKelompokId === 'none' ? 'text-white' : 'text-amber-900'}`}>
                  {loading ? '—' : stats.categorized}
                </p>
              </div>
              <Tags size={22} className={filterKelompokId === 'none' ? 'text-amber-100' : 'text-amber-600'} />
            </button>
          </div>
        </div>

        {/* Toolbar Filter & Toggle Pengelompokan */}
        <div className="bg-white rounded-2xl border border-zinc-200/80 p-4 space-y-3 shadow-2xs">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Switcher Pengelompokan */}
            <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-zinc-100 rounded-xl border border-zinc-200/70 w-fit">
              <button
                type="button"
                onClick={() => setViewMode('grouped_theme')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'grouped_theme'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <FolderTree size={14} />
                Kelompok Tema
              </button>
              <button
                type="button"
                onClick={() => setViewMode('grouped_kitab')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'grouped_kitab'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <BookOpen size={14} />
                Kelompok Kitab
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-white text-emerald-700 shadow-2xs'
                    : 'text-zinc-600 hover:text-zinc-900'
                }`}
              >
                <List size={14} />
                Tabel Penuh
              </button>
            </div>

            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <input
                type="text"
                placeholder="Cari matan Arab, terjemahan, perawi, judul brosur..."
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                className="w-full pl-9 pr-8 py-2 text-xs bg-zinc-50 border border-zinc-200 rounded-xl focus:bg-white focus:outline-none focus:border-emerald-500"
              />
              <Search size={14} className="text-zinc-400 absolute left-3 top-2.5" />
              {itemSearch && (
                <button
                  type="button"
                  onClick={() => setItemSearch('')}
                  className="absolute right-2.5 top-2 text-zinc-400 hover:text-zinc-700 cursor-pointer"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          </div>

          {/* Filter Dropdowns */}
          <div className="pt-3 border-t border-zinc-100 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {/* Brosur Terbit (Tahun + Brosur) */}
              <div className="sm:col-span-2 grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 px-0.5">
                    Tahun Terbit
                  </label>
                  <select
                    value={filterTahun}
                    onChange={(e) => { setFilterTahun(e.target.value); setFilterBrosurId('all'); }}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-zinc-700 focus:bg-white focus:border-emerald-500 outline-none cursor-pointer"
                  >
                    <option value="all">Semua ({availableYears.length})</option>
                    {availableYears.map(y => (
                      <option key={y} value={y.toString()}>{y}</option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 px-0.5">
                    Brosur Terbit
                  </label>
                  <select
                    value={filterBrosurId}
                    onChange={(e) => setFilterBrosurId(e.target.value)}
                    className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-zinc-700 focus:bg-white focus:border-emerald-500 outline-none cursor-pointer"
                  >
                    <option value="all">Semua Brosur Terbit ({filteredBrosurOptions.length})</option>
                    {filteredBrosurOptions.map(b => (
                      <option key={b.id} value={b.id}>
                        {b.tahun ? `[${b.tahun}] ` : ''}{b.judul}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Kitab */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 px-0.5">
                  Kitab
                </label>
                <select
                  value={filterRawiItem}
                  onChange={(e) => setFilterRawiItem(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-zinc-700 focus:bg-white focus:border-emerald-500 outline-none cursor-pointer"
                >
                  <option value="all">Semua Kitab ({availableRawiOptions.length})</option>
                  {availableRawiOptions.map(rw => (
                    <option key={rw.name} value={rw.name}>
                      {rw.name} ({rw.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Perawi */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 px-0.5">
                  Perawi
                </label>
                <select
                  value={filterPerawi}
                  onChange={(e) => setFilterPerawi(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-zinc-700 focus:bg-white focus:border-emerald-500 outline-none cursor-pointer"
                >
                  <option value="all">Semua Perawi ({availablePerawiOptions.length})</option>
                  {availablePerawiOptions.map(p => (
                    <option key={p.value} value={p.value}>
                      {p.label} ({p.count})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 items-end">
              {/* Sahabat */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 px-0.5">
                  Sahabat
                </label>
                <select
                  value={filterSahabat}
                  onChange={(e) => setFilterSahabat(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-zinc-700 focus:bg-white focus:border-emerald-500 outline-none cursor-pointer"
                >
                  <option value="all">Semua Sahabat ({availableSahabatOptions.length})</option>
                  {availableSahabatOptions.map(s => (
                    <option key={s.value} value={s.value}>
                      {s.label} ({s.count})
                    </option>
                  ))}
                </select>
              </div>

              {/* Kelompok Tema */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 px-0.5">
                  Kelompok Tema
                </label>
                <select
                  value={filterKelompokId}
                  onChange={(e) => setFilterKelompokId(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-zinc-700 focus:bg-white focus:border-emerald-500 outline-none cursor-pointer"
                >
                  <option value="all">Semua Tema ({kelompokList.length})</option>
                  <option value="none">Belum Bertema ({stats.uncategorized})</option>
                  {kelompokList.map(k => (
                    <option key={k.id} value={k.id}>{k.nama_kelompok}</option>
                  ))}
                </select>
              </div>

              {/* Status Verifikasi */}
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-wider text-zinc-400 mb-1 px-0.5">
                  Status
                </label>
                <select
                  value={filterStatus}
                  onChange={(e) => setFilterStatus(e.target.value as any)}
                  className="w-full bg-zinc-50 border border-zinc-200 rounded-xl px-2.5 py-2 text-xs font-semibold text-zinc-700 focus:bg-white focus:border-emerald-500 outline-none cursor-pointer"
                >
                  <option value="all">Semua Status</option>
                  <option value="terverifikasi">Terverifikasi</option>
                  <option value="mentah">Draft Mentah</option>
                </select>
              </div>

              {/* Tombol Reset Filter */}
              <div className="flex items-center justify-end">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  disabled={!hasActiveFilters}
                  className="w-full lg:w-auto inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-50 hover:text-zinc-900 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  <X size={13} />
                  Reset Filter
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* KONTEN UTAMA: GROUPED TABLES atau FULL TABLE */}
        {loading ? (
          <div className="bg-white rounded-2xl border border-zinc-200/80 py-16 text-center text-zinc-400">
            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
            <p className="text-xs font-semibold">Memuat daftar hasil dalil...</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-zinc-200/80 py-16 text-center text-zinc-400 text-xs">
            Tidak ada dalil yang cocok dengan filter saat ini.
          </div>
        ) : viewMode !== 'table' ? (
          /* MODE DIKELOMPOKKAN (Per Tema atau Per Kitab) */
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-zinc-500 px-1">
              <span>
                Menampilkan <strong className="text-zinc-800">{filteredItems.length}</strong> dalil dalam{' '}
                <strong className="text-zinc-800">{groupedSections.length}</strong> kelompok
              </span>
              <div className="flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-1.5 font-semibold text-zinc-600">
                  <span>Isi grup:</span>
                  <select
                    value={groupItemsPerPage}
                    onChange={(e) => setGroupItemsPerPage(Number(e.target.value))}
                    className="bg-white border border-zinc-200 rounded-lg px-2 py-1 text-xs font-semibold text-zinc-700 cursor-pointer focus:outline-none focus:border-emerald-500"
                  >
                    <option value={10}>10 / grup</option>
                    <option value={25}>25 / grup</option>
                    <option value={50}>50 / grup</option>
                    <option value={100}>100 / grup</option>
                  </select>
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setCollapsedGroups(new Set())}
                    className="text-emerald-700 hover:underline font-bold cursor-pointer"
                  >
                    Buka Semua
                  </button>
                  <span className="text-zinc-300">|</span>
                  <button
                    type="button"
                    onClick={() => setCollapsedGroups(new Set(groupedSections.map(g => g.key)))}
                    className="text-zinc-600 hover:underline font-bold cursor-pointer"
                  >
                    Tutup Semua
                  </button>
                </div>
              </div>
            </div>

            {paginatedGroups.map((group) => {
              const isCollapsed = collapsedGroups.has(group.key);
              const gTotalPages = Math.max(1, Math.ceil(group.items.length / groupItemsPerPage));
              const gSafePage = Math.min(groupPages[group.key] || 1, gTotalPages);
              const gStartIndex = (gSafePage - 1) * groupItemsPerPage;
              const gRows = group.items.slice(gStartIndex, gStartIndex + groupItemsPerPage);

              return (
                <div
                  key={group.key}
                  className="bg-white rounded-2xl border border-zinc-200/80 shadow-2xs overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.key)}
                    className="w-full px-5 py-3.5 bg-zinc-50/80 hover:bg-zinc-100/70 border-b border-zinc-200/70 flex items-center justify-between gap-3 transition cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2.5">
                      <ChevronDown
                        size={16}
                        className={`text-zinc-500 transition-transform ${isCollapsed ? '-rotate-90' : ''}`}
                      />
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-extrabold border ${getThemeBadgeClass(
                          group.badgeColor
                        )}`}
                      >
                        {group.title}
                      </span>
                      <span className="text-xs font-bold text-zinc-500">
                        {group.items.length} dalil
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-zinc-400">
                      {isCollapsed ? 'Klik untuk buka' : 'Klik untuk lipat'}
                    </span>
                  </button>

                  {!isCollapsed && (
                    <>
                      {renderRowsTable(gRows, gStartIndex)}
                      {group.items.length > groupItemsPerPage && (
                        <PaginationBar
                          compact
                          currentPage={gSafePage}
                          totalPages={gTotalPages}
                          totalItems={group.items.length}
                          pageSize={groupItemsPerPage}
                          unitLabel="dalil di kelompok ini"
                          onPageChange={(page) => setGroupPage(group.key, page)}
                        />
                      )}
                    </>
                  )}
                </div>
              );
            })}

            {/* Pagination Daftar Kelompok */}
            <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-2xs overflow-hidden">
              <PaginationBar
                currentPage={safeGroupListPage}
                totalPages={totalGroupPages}
                totalItems={groupedSections.length}
                pageSize={groupsPerPage}
                unitLabel="kelompok"
                pageSizeOptions={[5, 10, 20, 9999]}
                onPageChange={(page) => setGroupListPage(page)}
                onPageSizeChange={(size) => setGroupsPerPage(size)}
              />
            </div>
          </div>
        ) : (
          /* MODE TABEL PENUH */
          <div className="bg-white rounded-2xl border border-zinc-200/80 shadow-2xs overflow-hidden">
            {renderRowsTable(paginatedItems, startIndex)}

            <PaginationBar
              currentPage={safePage}
              totalPages={totalPages}
              totalItems={filteredItems.length}
              pageSize={itemsPerPage}
              unitLabel="dalil"
              pageSizeOptions={[10, 15, 25, 50, 100]}
              onPageChange={(page) => setCurrentPage(page)}
              onPageSizeChange={(size) => setItemsPerPage(size)}
            />
          </div>
        )}
      </div>

      {/* MODAL LIHAT DETAIL */}
      {viewItem && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-zinc-200 shadow-xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/70">
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900">
                  {viewItem.perawi_sumber || viewItem.rawi_kitab || 'Detail Dalil'}
                </h3>
                {viewItem.kelompok_hadist?.nama_kelompok && (
                  <span
                    className={`inline-flex mt-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold border ${getThemeBadgeClass(
                      viewItem.kelompok_hadist.warna_badge
                    )}`}
                  >
                    Tema: {viewItem.kelompok_hadist.nama_kelompok}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setViewItem(null)}
                className="p-1.5 text-zinc-400 hover:text-zinc-700 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4">
              {viewItem.kutipan_arab && viewItem.kutipan_arab !== '-' && (
                <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-200/70">
                  <p
                    className="text-xl text-zinc-900 font-semibold leading-loose text-right"
                    style={{ fontFamily: "'Amiri', serif" }}
                    dir="rtl"
                  >
                    {viewItem.kutipan_arab}
                  </p>
                </div>
              )}

              <div className="bg-zinc-50 p-4 rounded-xl border border-zinc-200/70">
                <p className="text-xs font-bold uppercase text-zinc-400 mb-1">Terjemahan</p>
                <p className="text-sm text-zinc-800 leading-relaxed">
                  &ldquo;{viewItem.terjemahan || '-'}&rdquo;
                </p>
              </div>

              {viewItem.catatan && (
                <div className="bg-amber-50/70 p-3.5 rounded-xl border border-amber-200 text-xs text-amber-900">
                  <strong>Catatan:</strong> {viewItem.catatan}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl border border-zinc-200/70">
                  <p className="text-zinc-400 text-[11px]">Kitab / Sumber</p>
                  <p className="font-bold text-zinc-800 mt-0.5">{viewItem.rawi_kitab || '-'}</p>
                </div>
                <div className="p-3 rounded-xl border border-zinc-200/70">
                  <p className="text-zinc-400 text-[11px]">Perawi Pertama</p>
                  <p className="font-bold text-zinc-800 mt-0.5">{viewItem.rawi_teratas || '-'}</p>
                </div>
                <div className="p-3 rounded-xl border border-zinc-200/70 col-span-2">
                  <p className="text-zinc-400 text-[11px]">Asal Brosur</p>
                  <p className="font-bold text-zinc-800 mt-0.5">
                    {viewItem.brosur ? `${viewItem.brosur.judul} (${viewItem.brosur.tahun})` : 'Arsip Umum'}
                  </p>
                </div>
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-100 bg-zinc-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const target = viewItem;
                  setViewItem(null);
                  openEditModal(target);
                }}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
              >
                Edit Dalil
              </button>
              <button
                type="button"
                onClick={() => setViewItem(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-zinc-200 text-zinc-700 hover:bg-zinc-100 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDIT DALIL & KELOMPOK */}
      {editingItem && (
        <div className="fixed inset-0 z-50 bg-zinc-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl border border-zinc-200 shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/70">
              <h3 className="text-sm font-extrabold text-zinc-900">Edit Dalil &amp; Kelompok Tema</h3>
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-3.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Kelompok / Tema</label>
                  <select
                    value={formKelompokId}
                    onChange={(e) => setFormKelompokId(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white focus:border-emerald-500 outline-none"
                  >
                    <option value="">-- Belum Bertema --</option>
                    {kelompokList.map(k => (
                      <option key={k.id} value={k.id}>{k.nama_kelompok}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Status Verifikasi</label>
                  <select
                    value={formStatus}
                    onChange={(e) => setFormStatus(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl bg-white focus:border-emerald-500 outline-none"
                  >
                    <option value="terverifikasi">Terverifikasi</option>
                    <option value="mentah">Draft Mentah</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Kitab / Sumber</label>
                  <input
                    type="text"
                    value={formRawiKitab}
                    onChange={(e) => setFormRawiKitab(e.target.value)}
                    placeholder="Contoh: Bukhari, Muslim, Al-Qur'an"
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Perawi Pertama (Sahabat)</label>
                  <input
                    type="text"
                    value={formRawiTeratas}
                    onChange={(e) => setFormRawiTeratas(e.target.value)}
                    placeholder="Contoh: Abu Hurairah RA"
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Juz</label>
                  <input
                    type="text"
                    value={formJuz}
                    onChange={(e) => setFormJuz(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">Halaman</label>
                  <input
                    type="text"
                    value={formHalaman}
                    onChange={(e) => setFormHalaman(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-emerald-500 outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-zinc-700 block mb-1">No. Hadist / Ayat</label>
                  <input
                    type="text"
                    value={formNoHadist}
                    onChange={(e) => setFormNoHadist(e.target.value)}
                    className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Sitasi Lengkap</label>
                <input
                  type="text"
                  value={formPerawiSumber}
                  onChange={(e) => setFormPerawiSumber(e.target.value)}
                  placeholder="Contoh: HR. Bukhari juz 1, hal. 80, no. 38"
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Teks Arab</label>
                <textarea
                  rows={3}
                  dir="rtl"
                  value={formArab}
                  onChange={(e) => setFormArab(e.target.value)}
                  style={{ fontFamily: "'Amiri', serif" }}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl text-base focus:border-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Terjemahan</label>
                <textarea
                  rows={4}
                  value={formTerjemahan}
                  onChange={(e) => setFormTerjemahan(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="font-bold text-zinc-700 block mb-1">Catatan Konteks</label>
                <input
                  type="text"
                  value={formCatatan}
                  onChange={(e) => setFormCatatan(e.target.value)}
                  className="w-full px-3 py-2 border border-zinc-200 rounded-xl focus:border-emerald-500 outline-none"
                />
              </div>
            </div>

            <div className="px-5 py-3.5 border-t border-zinc-100 bg-zinc-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditingItem(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-white border border-zinc-200 text-zinc-600 hover:bg-zinc-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingEdit ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
                Simpan Perubahan
              </button>
            </div>
          </form>
        </div>
      )}

      {/* DRAWER LOG EDITOR */}
      {showLogSidebar && (
        <div className="fixed inset-0 z-50 flex justify-end bg-zinc-900/30 backdrop-blur-2xs">
          <div className="w-full max-w-md bg-white h-full shadow-2xl border-l border-zinc-200 flex flex-col">
            <div className="p-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50">
              <div className="flex items-center gap-2">
                <History size={16} className="text-emerald-600" />
                <h3 className="text-sm font-extrabold text-zinc-900">Riwayat Perubahan Editor</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowLogSidebar(false)}
                className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4 space-y-3">
              {loadingLogs ? (
                <div className="py-10 text-center text-xs text-zinc-400">Memuat riwayat...</div>
              ) : editLogs.length === 0 ? (
                <div className="py-10 text-center text-xs text-zinc-400">Belum ada riwayat perubahan.</div>
              ) : (
                editLogs.map(log => (
                  <div key={log.id} className="p-3 rounded-xl border border-zinc-200/80 bg-zinc-50/50 space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-zinc-800">{log.editor_name}</span>
                      <span className="text-[10px] text-zinc-400">
                        {new Date(log.created_at).toLocaleDateString('id-ID')}
                      </span>
                    </div>
                    <p className="font-semibold text-emerald-700">{log.hadist_title}</p>
                    <p className="text-zinc-600">{log.field_changes}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export default function AdminHadistBrosurPage() {
  return (
    <Suspense
      fallback={
        <div className="p-12 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
          <Loader2 size={16} className="animate-spin text-emerald-600" />
          <span>Memuat data hadits...</span>
        </div>
      }
    >
      <AdminHadistBrosurContent />
    </Suspense>
  );
}
