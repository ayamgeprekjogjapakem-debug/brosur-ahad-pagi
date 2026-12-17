'use client';

import React, { useEffect, useState, useMemo } from 'react';
import { createClient } from '@/utils/supabase/client';
import { 
  Loader2, Plus, Edit2, Trash2, Search, Database, 
  FolderArchive, FileText, CheckSquare, Download,
  Sparkles, RefreshCw, ChevronLeft, ChevronRight, Filter, ArrowUpRight,
  CheckCircle2, X, BookOpen, Calendar, Eye, EyeOff, ArrowUpDown
} from 'lucide-react';
import Link from 'next/link';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import CategoryGeneratePipModal from './components/CategoryGeneratePipModal';
import {
  FOLDER_SORT_SETTINGS_KEY,
  FolderSortMode,
  FolderSortPreferencesMap,
  getFolderSortLabel,
  normalizeFolderSortMode,
  parseFolderSortPreferences,
  resolveFolderSortMode,
} from '@/utils/folderSortHelper';
import { sendHadistSyncPushNotification } from '@/utils/hadistPushNotif';
import { showSnackbar } from '@/utils/snackbar';
import { buildCategorySlug, sortCategoriesAndYears } from '@/utils/slug';

interface AdminDataBrosurViewProps {
  initialTab?: 'brosur' | 'koleksi' | 'tahun';
}

function formatBrosurTime(createdAt?: string | null, updatedAt?: string | null) {
  const cTime = createdAt ? new Date(createdAt).getTime() : 0;
  const uTime = updatedAt ? new Date(updatedAt).getTime() : 0;
  const isEdited = uTime > 0 && cTime > 0 && Math.abs(uTime - cTime) > 60_000;
  const target = isEdited ? updatedAt : createdAt || updatedAt;
  if (!target) return null;

  const d = new Date(target);
  if (isNaN(d.getTime())) return null;

  const dateText = d.toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const timeText = d.toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });

  const formatFull = (iso?: string | null) => {
    if (!iso) return '-';
    const dt = new Date(iso);
    if (isNaN(dt.getTime())) return '-';
    return `${dt.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' })} ${dt.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false })}`;
  };

  return {
    badge: isEdited ? 'Diedit' : 'Upload',
    isEdited,
    dateText,
    timeText,
    tooltip: `Upload: ${formatFull(createdAt)}\nDiedit: ${formatFull(updatedAt)}`,
  };
}

export default function AdminDataBrosurView({ initialTab = 'brosur' }: AdminDataBrosurViewProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const supabase = createClient();

  // Tab State: 'brosur' | 'koleksi' | 'tahun'
  const [activeTab, setActiveTab] = useState<'brosur' | 'koleksi' | 'tahun'>(initialTab);

  // Brosur List State
  const [brosurs, setBrosurs] = useState<any[]>([]);
  const [folders, setFolders] = useState<any[]>([]);
  const [availableYears, setAvailableYears] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [metadataLoading, setMetadataLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Count Maps (Jumlah brosur per koleksi & per tahun/kategori)
  const [folderCounts, setFolderCounts] = useState<Record<string, number>>({});
  const [yearCounts, setYearCounts] = useState<Record<string, number>>({});
  const [yearBrosurIdsMap, setYearBrosurIdsMap] = useState<Record<string, string[]>>({});

  // Pagination & Filters Brosur
  const [currentPage, setCurrentPage] = useState(1);
  const [totalBrosurs, setTotalBrosurs] = useState(0);
  const [globalTotalBrosurs, setGlobalTotalBrosurs] = useState(0);
  const [generateModalTarget, setGenerateModalTarget] = useState<{
    year: string;
    totalCount: number;
    unparsedCount: number;
  } | null>(null);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [filterFolder, setFilterFolder] = useState<string>(searchParams?.get('folder') || '');
  const [filterTahun, setFilterTahun] = useState<string>(searchParams?.get('tahun') || '');
  const [filterParsing, setFilterParsing] = useState<'all' | 'sudah' | 'belum'>('all');
  const [sortBy, setSortBy] = useState<string>('terbaru');
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Pagination & Filter untuk Tab Koleksi
  const [searchKoleksi, setSearchKoleksi] = useState('');
  const [pageKoleksi, setPageKoleksi] = useState(1);
  const itemsPerKoleksiPage = 9;

  // Koleksi Modal & Action State (Tambah / Edit / Hapus)
  const [isFolderModalOpen, setIsFolderModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState<any | null>(null);
  const [folderName, setFolderName] = useState('');
  const [folderSlug, setFolderSlug] = useState('');
  const [folderDesc, setFolderDesc] = useState('');
  const [folderSlugTouched, setFolderSlugTouched] = useState(false);
  const [folderIsEnabled, setFolderIsEnabled] = useState(true);
  const [isSavingFolder, setIsSavingFolder] = useState(false);
  const [folderModalError, setFolderModalError] = useState('');
  const [deletingFolderId, setDeletingFolderId] = useState<string | null>(null);

  // Koleksi Enable/Disable & Urutan Judul State (Persisted in system_settings)
  const [disabledFolders, setDisabledFolders] = useState<string[]>([]);
  const [isTogglingFolderId, setIsTogglingFolderId] = useState<string | null>(null);
  const [folderSortPrefs, setFolderSortPrefs] = useState<FolderSortPreferencesMap>({});
  const [folderSortModeInput, setFolderSortModeInput] = useState<FolderSortMode>('default');
  const [isSavingSortFolderId, setIsSavingSortFolderId] = useState<string | null>(null);

  // Pagination & Filter untuk Tab Tahun (tersinkron dengan ?page= di URL)
  const [searchTahun, setSearchTahun] = useState('');
  const [pageTahun, setPageTahun] = useState(() =>
    Math.max(1, parseInt(searchParams?.get('page') || '1', 10) || 1)
  );
  const itemsPerTahunPage = 12;

  const updatePageTahun = (nextPage: number) => {
    const safePage = Math.max(1, nextPage);
    setPageTahun(safePage);
    if (activeTab === 'tahun' && pathname) {
      const params = new URLSearchParams(searchParams?.toString() || '');
      if (safePage <= 1) {
        params.delete('page');
      } else {
        params.set('page', String(safePage));
      }
      const qs = params.toString();
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }
  };

  useEffect(() => {
    if (activeTab !== 'tahun') return;
    const urlPage = Math.max(1, parseInt(searchParams?.get('page') || '1', 10) || 1);
    setPageTahun(prev => (prev === urlPage ? prev : urlPage));
  }, [activeTab, searchParams]);

  // Tahun Modal State (Tambah Tahun)
  const [isYearModalOpen, setIsYearModalOpen] = useState(false);
  const [newYearInput, setNewYearInput] = useState(new Date().getFullYear().toString());
  const [isSavingYear, setIsSavingYear] = useState(false);
  const [yearModalError, setYearModalError] = useState('');

  // Parsing Stats State (hadist_brosur)
  const [parsingStats, setParsingStats] = useState<{
    totalHadist: number;
    parsedBrosurIds: Set<string>;
    hadistCountMap: Record<string, number>;
  }>({
    totalHadist: 0,
    parsedBrosurIds: new Set(),
    hadistCountMap: {},
  });

  // Quick Assign Folder Modal State
  const [quickFolderBrosur, setQuickFolderBrosur] = useState<any | null>(null);
  const [quickSelectedFolderId, setQuickSelectedFolderId] = useState<string>('');
  const [isSavingQuickFolder, setIsSavingQuickFolder] = useState(false);

  // Single & Batch Parsing State
  const [parsingBrosurId, setParsingBrosurId] = useState<string | null>(null);
  const [isBatchParsing, setIsBatchParsing] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number; currentTitle: string }>({
    current: 0,
    total: 0,
    currentTitle: '',
  });

  // Snackbar Notification State
  const [snackbar, setSnackbar] = useState<{ show: boolean; message: string; sub?: string } | null>(null);

  // Sinkronkan tab dari prop atau search param 'tab'
  useEffect(() => {
    const qTab = searchParams?.get('tab');
    if (qTab === 'koleksi' || qTab === 'folder') {
      setActiveTab('koleksi');
    } else if (qTab === 'tahun') {
      setActiveTab('tahun');
    } else if (pathname.includes('/koleksi')) {
      setActiveTab('koleksi');
    } else if (pathname.includes('/kategori/tahun') || pathname.includes('/tahun')) {
      setActiveTab('tahun');
    } else {
      setActiveTab(initialTab);
    }
  }, [searchParams, pathname, initialTab]);

  // Sinkronkan filter folder dan tahun dari URL search params
  useEffect(() => {
    const qFolder = searchParams?.get('folder');
    const qTahun = searchParams?.get('tahun');
    
    if (qFolder !== null && qFolder !== undefined) {
      setFilterFolder(qFolder);
      setActiveTab('brosur');
      setCurrentPage(1);
    }
    if (qTahun !== null && qTahun !== undefined) {
      setFilterTahun(qTahun);
      setActiveTab('brosur');
      setCurrentPage(1);
    }
  }, [searchParams]);

  // Snackbar feedback dari action create/update/delete
  useEffect(() => {
    const success = searchParams?.get('success');
    const title = searchParams?.get('title');

    if (success === 'created') {
      setSnackbar({
        show: true,
        message: 'Brosur Berhasil Ditambahkan',
        sub: title ? `"${decodeURIComponent(title)}" kini ada di posisi paling atas.` : 'Data telah tersimpan di urutan teratas.'
      });
    } else if (success === 'updated') {
      setSnackbar({
        show: true,
        message: 'Brosur Berhasil Diperbarui',
        sub: title ? `Perubahan pada "${decodeURIComponent(title)}" telah disimpan.` : 'Perubahan data telah disimpan.'
      });
    } else if (success === 'deleted') {
      setSnackbar({
        show: true,
        message: 'Brosur Berhasil Dihapus',
        sub: title ? `"${decodeURIComponent(title)}" telah dihapus dari sistem.` : 'Data telah dihapus.'
      });
    }

    if (success) {
      const timer = setTimeout(() => {
        router.replace('/admin/data-brosur');
      }, 500);

      const hideTimer = setTimeout(() => {
        setSnackbar(null);
      }, 5000);

      return () => {
        clearTimeout(timer);
        clearTimeout(hideTimer);
      };
    }
  }, [searchParams, router]);

  // Debounce search input brosur
  useEffect(() => {
    const delayDebounceFn = setTimeout(() => {
      setSearchTerm(search);
      setCurrentPage(1);
    }, 400);
    return () => clearTimeout(delayDebounceFn);
  }, [search]);

  // Fetch Metadata Folders & Years
  const fetchFolders = async () => {
    const { data } = await supabase.from('folders').select('id, name, slug, description, created_at').order('name');
    if (data) setFolders(data);

    try {
      const { data: settingsRows } = await supabase
        .from('system_settings')
        .select('key, value')
        .in('key', ['disabled_folders', FOLDER_SORT_SETTINGS_KEY]);

      for (const row of settingsRows || []) {
        if (row.key === 'disabled_folders' && row.value) {
          const parsed = JSON.parse(row.value);
          if (Array.isArray(parsed)) setDisabledFolders(parsed);
        } else if (row.key === FOLDER_SORT_SETTINGS_KEY && row.value) {
          setFolderSortPrefs(parseFolderSortPreferences(row.value));
        }
      }
    } catch (e) {
      console.warn('Gagal membaca pengaturan koleksi:', e);
    }
  };

  const fetchYears = async () => {
    try {
      const allYears = new Set<string>();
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
          data.forEach(d => {
            if (d.tahun !== null && d.tahun !== undefined && String(d.tahun).trim() !== '') {
              allYears.add(String(d.tahun).trim());
            }
          });
          if (data.length < step) {
            hasMore = false;
          } else {
            from += step;
          }
        }
      }

      // Ambil daftar custom_years (tahun maupun kategori teks) yang tersimpan di system_settings
      try {
        const { data: customYearsSetting } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'custom_years')
          .single();

        if (customYearsSetting && customYearsSetting.value) {
          const parsed = JSON.parse(customYearsSetting.value);
          if (Array.isArray(parsed)) {
            parsed.forEach((y: any) => {
              const str = String(y || '').trim();
              if (str) allYears.add(str);
            });
          }
        }
      } catch (err) {
        console.warn('Could not load custom_years setting:', err);
      }

      setAvailableYears(sortCategoriesAndYears(Array.from(allYears)));
    } catch (e) {
      console.error('Error fetching available years:', e);
      setAvailableYears([]);
    }
  };

  // Hitung jumlah brosur per folder dan per tahun secara akurat (full pagination > 1.000 baris)
  const fetchCounts = async () => {
    try {
      const fCounts: Record<string, number> = {};
      const yCounts: Record<string, number> = {};
      const yIdMap: Record<string, string[]> = {};
      let from = 0;
      const step = 1000;
      let hasMore = true;

      while (hasMore) {
        const { data, error } = await supabase
          .from('brosur')
          .select('id, folder_id, tahun')
          .range(from, from + step - 1);

        if (error || !data || data.length === 0) {
          hasMore = false;
        } else {
          data.forEach((b: any) => {
            if (b.folder_id) {
              fCounts[b.folder_id] = (fCounts[b.folder_id] || 0) + 1;
            }
            if (b.tahun !== null && b.tahun !== undefined && String(b.tahun).trim() !== '') {
              const key = String(b.tahun).trim();
              yCounts[key] = (yCounts[key] || 0) + 1;
              if (b.id) {
                if (!yIdMap[key]) yIdMap[key] = [];
                yIdMap[key].push(b.id);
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

      setFolderCounts(fCounts);
      setYearCounts(yCounts);
      setYearBrosurIdsMap(yIdMap);
    } catch (e) {
      console.error('Error fetching counts:', e);
    }
  };

  const fetchParsingStats = async () => {
    try {
      const idSet = new Set<string>();
      const countMap: Record<string, number> = {};
      let from = 0;
      const step = 1000;
      let hasMore = true;
      let total = 0;

      while (hasMore) {
        const { data, count, error } = await supabase
          .from('hadist_brosur')
          .select('brosur_id', { count: 'exact' })
          .not('brosur_id', 'is', null)
          .range(from, from + step - 1);

        if (error || !data || data.length === 0) {
          hasMore = false;
        } else {
          if (count !== null && total === 0) total = count;
          data.forEach((item: any) => {
            if (item.brosur_id) {
              idSet.add(item.brosur_id);
              countMap[item.brosur_id] = (countMap[item.brosur_id] || 0) + 1;
            }
          });
          if (data.length < step) {
            hasMore = false;
          } else {
            from += step;
          }
        }
      }

      setParsingStats({
        totalHadist: total || idSet.size,
        parsedBrosurIds: idSet,
        hadistCountMap: countMap,
      });
    } catch (e) {
      console.error('Error fetching parsing stats:', e);
    }
  };

  useEffect(() => {
    let active = true;
    const loadMetadata = async () => {
      setMetadataLoading(true);
      try {
        await Promise.all([
          fetchFolders(),
          fetchYears(),
          fetchCounts(),
          fetchParsingStats(),
          (async () => {
            const { count } = await supabase
              .from('brosur')
              .select('id', { count: 'exact', head: true });
            if (active && typeof count === 'number') {
              setGlobalTotalBrosurs(count);
              setTotalBrosurs(prev => (prev === 0 ? count : prev));
            }
          })(),
        ]);
      } finally {
        if (active) setMetadataLoading(false);
      }
    };
    loadMetadata();
    return () => {
      active = false;
    };
  }, []);

  // Fetch Brosur Data
  const fetchBrosurs = async () => {
    setLoading(true);

    // Jika filter parsing "sudah", gunakan !inner join agar native SQL inner join tanpa URL overhead
    const selectClause = filterParsing === 'sudah'
      ? 'id, judul, tahun, slug, created_at, updated_at, folder_id, folders(name), hadist_brosur!inner(id)'
      : 'id, judul, tahun, slug, created_at, updated_at, folder_id, folders(name), hadist_brosur(id)';

    let query = supabase
      .from('brosur')
      .select(selectClause, { count: 'exact' });

    if (sortBy === 'terbaru') {
      query = query.order('created_at', { ascending: false, nullsFirst: false });
    } else if (sortBy === 'tahun_desc') {
      query = query.order('tahun', { ascending: false }).order('judul', { ascending: true });
    } else if (sortBy === 'tahun_asc') {
      query = query.order('tahun', { ascending: true }).order('judul', { ascending: true });
    } else if (sortBy === 'judul_asc') {
      query = query.order('judul', { ascending: true });
    } else if (sortBy === 'judul_desc') {
      query = query.order('judul', { ascending: false });
    }

    if (searchTerm.trim()) {
      query = query.ilike('judul', `%${searchTerm.trim()}%`);
    }

    if (filterFolder) {
      if (filterFolder === 'none') {
        query = query.is('folder_id', null);
      } else {
        query = query.eq('folder_id', filterFolder);
      }
    }

    if (filterTahun) {
      query = query.eq('tahun', filterTahun);
    }

    const from = (currentPage - 1) * itemsPerPage;
    const to = from + itemsPerPage - 1;

    // Penanganan akurat untuk filter "Belum Diparsing" (menghindari batas 150 ID IN/NOT IN & halaman bolong)
    if (filterParsing === 'belum') {
      let currentSet = parsingStats.parsedBrosurIds;
      if (currentSet.size === 0) {
        const tempSet = new Set<string>();
        let hFrom = 0;
        let hMore = true;
        while (hMore) {
          const { data: hData } = await supabase
            .from('hadist_brosur')
            .select('brosur_id')
            .not('brosur_id', 'is', null)
            .range(hFrom, hFrom + 999);
          if (!hData || hData.length === 0) {
            hMore = false;
          } else {
            hData.forEach((h: any) => {
              if (h.brosur_id) tempSet.add(h.brosur_id);
            });
            if (hData.length < 1000) hMore = false;
            else hFrom += 1000;
          }
        }
        currentSet = tempSet;
      }

      const orderedUnparsedIds: string[] = [];
      let idFrom = 0;
      let idMore = true;
      while (idMore) {
        let idQuery = supabase.from('brosur').select('id');
        if (sortBy === 'terbaru') {
          idQuery = idQuery.order('created_at', { ascending: false, nullsFirst: false });
        } else if (sortBy === 'tahun_desc') {
          idQuery = idQuery.order('tahun', { ascending: false }).order('judul', { ascending: true });
        } else if (sortBy === 'tahun_asc') {
          idQuery = idQuery.order('tahun', { ascending: true }).order('judul', { ascending: true });
        } else if (sortBy === 'judul_asc') {
          idQuery = idQuery.order('judul', { ascending: true });
        } else if (sortBy === 'judul_desc') {
          idQuery = idQuery.order('judul', { ascending: false });
        }
        if (searchTerm.trim()) idQuery = idQuery.ilike('judul', `%${searchTerm.trim()}%`);
        if (filterFolder) {
          idQuery = filterFolder === 'none' ? idQuery.is('folder_id', null) : idQuery.eq('folder_id', filterFolder);
        }
        if (filterTahun) idQuery = idQuery.eq('tahun', filterTahun);

        const { data: idRows, error: idErr } = await idQuery.range(idFrom, idFrom + 999);
        if (idErr || !idRows || idRows.length === 0) {
          idMore = false;
        } else {
          idRows.forEach((r: any) => {
            if (r.id && !currentSet.has(r.id)) {
              orderedUnparsedIds.push(r.id);
            }
          });
          if (idRows.length < 1000) idMore = false;
          else idFrom += 1000;
        }
      }

      const pageIds = orderedUnparsedIds.slice(from, to + 1);
      setTotalBrosurs(orderedUnparsedIds.length);
      if (pageIds.length === 0) {
        setBrosurs([]);
        setLoading(false);
        return;
      }

      const { data: pageRows, error: pageErr } = await supabase
        .from('brosur')
        .select('id, judul, tahun, slug, created_at, updated_at, folder_id, folders(name)')
        .in('id', pageIds);

      if (!pageErr && pageRows) {
        const rowMap = new Map(pageRows.map((r: any) => [r.id, r]));
        const sortedRows = pageIds
          .map(id => rowMap.get(id))
          .filter(Boolean)
          .map((r: any) => ({ ...r, hadist_brosur: [] }));
        setBrosurs(sortedRows);
      } else if (pageErr) {
        console.error('Error fetching unparsed brosur page:', pageErr);
      }
      setLoading(false);
      return;
    }

    let { data, count, error } = await query.range(from, to);

    // Fallback jika relasi PostgREST hadist_brosur <-> brosur belum ada di schema cache
    if (error && (error.message?.includes('relationship') || error.code === 'PGRST200')) {
      let fallbackQuery = supabase
        .from('brosur')
        .select('id, judul, tahun, slug, created_at, updated_at, folder_id, folders(name)', { count: 'exact' });

      if (sortBy === 'terbaru') {
        fallbackQuery = fallbackQuery.order('created_at', { ascending: false, nullsFirst: false });
      } else if (sortBy === 'tahun_desc') {
        fallbackQuery = fallbackQuery.order('tahun', { ascending: false }).order('judul', { ascending: true });
      } else if (sortBy === 'tahun_asc') {
        fallbackQuery = fallbackQuery.order('tahun', { ascending: true }).order('judul', { ascending: true });
      } else if (sortBy === 'judul_asc') {
        fallbackQuery = fallbackQuery.order('judul', { ascending: true });
      } else if (sortBy === 'judul_desc') {
        fallbackQuery = fallbackQuery.order('judul', { ascending: false });
      }

      if (searchTerm.trim()) {
        fallbackQuery = fallbackQuery.ilike('judul', `%${searchTerm.trim()}%`);
      }

      if (filterFolder) {
        if (filterFolder === 'none') {
          fallbackQuery = fallbackQuery.is('folder_id', null);
        } else {
          fallbackQuery = fallbackQuery.eq('folder_id', filterFolder);
        }
      }

      if (filterTahun) {
        fallbackQuery = fallbackQuery.eq('tahun', filterTahun);
      }

      if (filterParsing === 'sudah') {
        const parsedIds = Array.from(parsingStats.parsedBrosurIds);
        if (parsedIds.length > 0) {
          fallbackQuery = fallbackQuery.in('id', parsedIds);
        } else {
          fallbackQuery = fallbackQuery.eq('id', '__no_parsed__');
        }
      }

      const fbRes = await fallbackQuery.range(from, to);
      data = fbRes.data
        ? fbRes.data.map((b: any) => {
            const hCount = parsingStats.hadistCountMap[b.id] || 0;
            return {
              ...b,
              hadist_brosur: hCount > 0 ? Array.from({ length: hCount }, () => ({ id: 'parsed' })) : [],
            };
          })
        : null;
      count = fbRes.count;
      error = fbRes.error;
    }

    if (!error && data) {
      setBrosurs(data);
      if (count !== null) setTotalBrosurs(count);
    } else if (error) {
      console.error('Error fetching brosurs:', error);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (activeTab === 'brosur') {
      fetchBrosurs();
    }
  }, [activeTab, searchTerm, filterFolder, filterTahun, filterParsing, sortBy, currentPage, itemsPerPage]);

  // Handler Parsing Hadits Tunggal via DeepSeek AI (Realtime)
  const handleParseSingleBrosur = async (brosurId: string, judul: string, isReparse = false) => {
    setParsingBrosurId(brosurId);
    try {
      const res = await fetch('/api/hadist/generate-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brosur_id: brosurId,
          judul,
          auto_save: true,
          replace_existing: isReparse,
          skip_if_unchanged: false,
          status_hadist: 'terverifikasi',
        }),
      });

      const result = await res.json();
      if (!res.ok) {
        throw new Error(result.error || 'Gagal memproses ekstraksi AI brosur');
      }

      const count = result.savedCount ?? result.count ?? result.items?.length ?? 0;

      // Perbarui state brosurs di tabel secara realtime
      setBrosurs(prev => prev.map(b => {
        if (b.id === brosurId) {
          return {
            ...b,
            hadist_brosur: count > 0 ? Array(count).fill({ id: 'parsed' }) : [],
          };
        }
        return b;
      }));

      // Perbarui statistik
      setParsingStats(prev => {
        const newSet = new Set(prev.parsedBrosurIds);
        const newMap = { ...prev.hadistCountMap };
        if (count > 0) {
          newSet.add(brosurId);
          newMap[brosurId] = count;
        } else {
          newSet.delete(brosurId);
          delete newMap[brosurId];
        }
        return {
          totalHadist: Math.max(0, prev.totalHadist + count),
          parsedBrosurIds: newSet,
          hadistCountMap: newMap,
        };
      });

      if (count > 0) {
        await sendHadistSyncPushNotification({
          kind: isReparse ? 'adjust' : 'extract',
          itemCount: count,
          brosurCount: 1,
          sampleTitle: judul,
        });
        showSnackbar({
          title: isReparse ? 'Ekstraksi Ulang AI Berhasil!' : 'Ekstraksi AI Hadits Berhasil!',
          message: `Ditemukan & disimpan ${count} dalil dari brosur "${judul}".`,
          variant: 'success',
        });
      } else {
        showSnackbar({
          title: 'Ekstraksi AI Selesai',
          message: `Tidak ditemukan kutipan hadits/ayat pada brosur "${judul}".`,
          variant: 'info',
        });
      }
    } catch (err: any) {
      console.error('Error parsing single brosur with AI:', err);
      showSnackbar({
        title: `Gagal Ekstrak "${judul}"`,
        message: err.message || 'Terjadi kesalahan saat memanggil AI.',
        variant: 'error',
      });
    } finally {
      setParsingBrosurId(null);
    }
  };

  // Handler Batch Parsing via AI untuk semua brosur yang belum diparsing di halaman aktif
  const handleBatchParseCurrentPage = async () => {
    const unparsedOnPage = brosurs.filter(b => !b.hadist_brosur || b.hadist_brosur.length === 0);

    if (unparsedOnPage.length === 0) {
      alert('Semua brosur yang tampil pada halaman ini sudah diparsing.');
      return;
    }

    if (!confirm(`Mulai ekstraksi AI (DeepSeek) untuk ${unparsedOnPage.length} brosur yang belum diekstrak pada halaman ini?`)) {
      return;
    }

    setIsBatchParsing(true);
    let totalFound = 0;
    let successCount = 0;

    for (let i = 0; i < unparsedOnPage.length; i++) {
      const bro = unparsedOnPage[i];
      setBatchProgress({
        current: i + 1,
        total: unparsedOnPage.length,
        currentTitle: bro.judul || 'Brosur',
      });

      try {
        const res = await fetch('/api/hadist/generate-ai', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            brosur_id: bro.id,
            judul: bro.judul || '',
            auto_save: true,
            replace_existing: true,
            skip_if_unchanged: false,
            status_hadist: 'terverifikasi',
          }),
        });

        if (res.ok) {
          const result = await res.json();
          const count = result.savedCount ?? result.count ?? result.items?.length ?? 0;
          totalFound += count;
          successCount++;

          setBrosurs(prev => prev.map(b => {
            if (b.id === bro.id) {
              return {
                ...b,
                hadist_brosur: count > 0 ? Array(count).fill({ id: 'parsed' }) : [],
              };
            }
            return b;
          }));

          if (count > 0) {
            setParsingStats(prev => {
              const newSet = new Set(prev.parsedBrosurIds);
              newSet.add(bro.id);
              return {
                totalHadist: prev.totalHadist + count,
                parsedBrosurIds: newSet,
                hadistCountMap: { ...prev.hadistCountMap, [bro.id]: count },
              };
            });
          }
        }
      } catch (e) {
        console.error(`Error batch parsing ${bro.id}:`, e);
      }
    }

    setIsBatchParsing(false);
    setBatchProgress({ current: 0, total: 0, currentTitle: '' });

    if (totalFound > 0) {
      await sendHadistSyncPushNotification({
        kind: 'extract',
        itemCount: totalFound,
        brosurCount: successCount,
      });
    }

    showSnackbar({
      title: 'Batch Ekstraksi AI Selesai!',
      message: `Berhasil memproses ${successCount} brosur. Total ${totalFound} dalil berhasil diekstrak.`,
      variant: totalFound > 0 ? 'success' : 'info',
    });
    fetchParsingStats();
  };

  const handleDeleteBrosur = async (id: string, judul: string) => {
    if (!confirm(`Hapus brosur "${judul}"?`)) return;
    setDeletingId(id);
    try {
      await supabase.from('brosur_chunks').delete().eq('brosur_id', id);
      const { error } = await supabase.from('brosur').delete().eq('id', id);
      if (error) throw error;
      setBrosurs(prev => prev.filter(b => b.id !== id));
      setTotalBrosurs(prev => Math.max(0, prev - 1));
      
      setSnackbar({
        show: true,
        message: 'Brosur Berhasil Dihapus',
        sub: `"${judul}" telah dihapus dari sistem.`
      });
      setTimeout(() => setSnackbar(null), 4000);
    } catch (err: any) {
      alert(`Gagal menghapus brosur: ${err.message}`);
    } finally {
      setDeletingId(null);
    }
  };

  // Helper & Handlers untuk Manajemen Koleksi Tematik
  const generateSlug = (text: string) => {
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)+/g, '');
  };

  const handleFolderNameChange = (val: string) => {
    setFolderName(val);
    if (!folderSlugTouched) {
      setFolderSlug(generateSlug(val));
    }
  };

  const handleOpenCreateFolder = () => {
    setEditingFolder(null);
    setFolderName('');
    setFolderSlug('');
    setFolderDesc('');
    setFolderSlugTouched(false);
    setFolderIsEnabled(true);
    setFolderSortModeInput('default');
    setFolderModalError('');
    setIsFolderModalOpen(true);
  };

  const handleOpenEditFolder = (f: any) => {
    setEditingFolder(f);
    setFolderName(f.name || '');
    setFolderSlug(f.slug || '');
    setFolderDesc(f.description || '');
    setFolderSlugTouched(true);
    const isCurrentlyDisabled = disabledFolders.includes(f.slug) || disabledFolders.includes(f.id);
    setFolderIsEnabled(!isCurrentlyDisabled);
    setFolderSortModeInput(resolveFolderSortMode(folderSortPrefs, f));
    setFolderModalError('');
    setIsFolderModalOpen(true);
  };

  const persistFolderSortMode = async (
    f: { id?: string | null; slug?: string | null; name?: string | null },
    nextMode: FolderSortMode,
    showToast = true
  ) => {
    const normalized = normalizeFolderSortMode(nextMode);
    const updated: FolderSortPreferencesMap = { ...folderSortPrefs };
    if (f.id) delete updated[String(f.id)];
    if (f.slug) {
      delete updated[String(f.slug)];
      delete updated[String(f.slug).toLowerCase()];
    }
    if (normalized !== 'default') {
      if (f.id) updated[String(f.id)] = normalized;
      if (f.slug) updated[String(f.slug).toLowerCase()] = normalized;
    }

    setFolderSortPrefs(updated);
    if (f.id) setIsSavingSortFolderId(String(f.id));
    try {
      await supabase.from('system_settings').upsert({
        key: FOLDER_SORT_SETTINGS_KEY,
        value: JSON.stringify(updated),
      });
      if (showToast) {
        setSnackbar({
          show: true,
          message: 'Urutan Koleksi Diperbarui',
          sub: `Urutan "${f.name || f.slug}" di Web & Flutter diatur ke: ${getFolderSortLabel(normalized)}.`,
        });
        setTimeout(() => setSnackbar(null), 4000);
      }
    } catch (err: any) {
      console.error('Error updating folder sort preference:', err);
      alert(`Gagal menyimpan urutan koleksi: ${err.message}`);
    } finally {
      setIsSavingSortFolderId(null);
    }
  };

  const handleToggleFolderVisibility = async (f: any) => {
    const isCurrentlyDisabled = disabledFolders.includes(f.slug) || disabledFolders.includes(f.id);
    const identifier = f.slug || f.id;

    const updated = isCurrentlyDisabled
      ? disabledFolders.filter((item) => item !== f.slug && item !== f.id && item !== identifier)
      : Array.from(new Set([...disabledFolders, f.slug, f.id].filter(Boolean)));

    setDisabledFolders(updated);
    setIsTogglingFolderId(f.id);

    try {
      await supabase.from('system_settings').upsert({
        key: 'disabled_folders',
        value: JSON.stringify(updated),
      });

      setSnackbar({
        show: true,
        message: isCurrentlyDisabled ? 'Koleksi Diaktifkan' : 'Koleksi Dinonaktifkan',
        sub: isCurrentlyDisabled
          ? `Koleksi "${f.name}" kini aktif dan muncul di publik (/koleksi/${f.slug} & Sidebar).`
          : `Koleksi "${f.name}" disembunyikan dari publik (hanya terlihat oleh admin).`
      });
      setTimeout(() => setSnackbar(null), 4000);
    } catch (err: any) {
      console.error('Error toggling visibility:', err);
      alert(`Gagal mengubah status: ${err.message}`);
    } finally {
      setIsTogglingFolderId(null);
    }
  };

  const handleSaveFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    setFolderModalError('');

    const trimmedName = folderName.trim();
    const trimmedSlug = (folderSlug || generateSlug(trimmedName)).trim();
    const trimmedDesc = folderDesc.trim();

    if (!trimmedName) {
      setFolderModalError('Nama koleksi wajib diisi.');
      return;
    }
    if (!trimmedSlug) {
      setFolderModalError('Slug koleksi wajib diisi.');
      return;
    }

    setIsSavingFolder(true);

    try {
      let savedFolderId = editingFolder?.id;

      if (editingFolder) {
        const { error } = await supabase
          .from('folders')
          .update({
            name: trimmedName,
            slug: trimmedSlug,
            description: trimmedDesc || null,
          })
          .eq('id', editingFolder.id);

        if (error) throw error;

        setSnackbar({
          show: true,
          message: 'Koleksi Berhasil Diperbarui',
          sub: `Perubahan "${trimmedName}" telah disimpan.`
        });
      } else {
        const { data: newF, error } = await supabase
          .from('folders')
          .insert({
            name: trimmedName,
            slug: trimmedSlug,
            description: trimmedDesc || null,
          })
          .select('id')
          .single();

        if (error) throw error;
        savedFolderId = newF?.id;

        setSnackbar({
          show: true,
          message: 'Koleksi Berhasil Ditambahkan',
          sub: `Koleksi "${trimmedName}" siap digunakan untuk mengelompokkan brosur.`
        });
      }

      // Sinkronkan status enable/disable ke system_settings
      const updatedDisabled = folderIsEnabled
        ? disabledFolders.filter((item) => item !== trimmedSlug && item !== savedFolderId)
        : Array.from(new Set([...disabledFolders, trimmedSlug, savedFolderId].filter(Boolean)));

      setDisabledFolders(updatedDisabled);
      await supabase.from('system_settings').upsert({
        key: 'disabled_folders',
        value: JSON.stringify(updatedDisabled),
      });

      await persistFolderSortMode(
        { id: savedFolderId, slug: trimmedSlug, name: trimmedName },
        folderSortModeInput,
        false
      );

      setTimeout(() => setSnackbar(null), 4000);
      setIsFolderModalOpen(false);
      await fetchFolders();
      await fetchCounts();
    } catch (err: any) {
      console.error('Error saving folder:', err);
      setFolderModalError(err.message || 'Gagal menyimpan koleksi. Pastikan slug unik.');
    } finally {
      setIsSavingFolder(false);
    }
  };

  const handleDeleteFolder = async (id: string, name: string, count: number) => {
    if (count > 0) {
      const confirmMsg = `Perhatian: Koleksi "${name}" memiliki ${count} brosur.\n\nApakah Anda yakin ingin menghapus koleksi ini? Brosur di dalamnya akan tetap tersimpan tapi tidak lagi terhubung ke koleksi ini.`;
      if (!confirm(confirmMsg)) return;
    } else {
      if (!confirm(`Hapus koleksi "${name}"?`)) return;
    }

    setDeletingFolderId(id);
    try {
      if (count > 0) {
        await supabase.from('brosur').update({ folder_id: null }).eq('folder_id', id);
      }
      const { error } = await supabase.from('folders').delete().eq('id', id);
      if (error) throw error;

      setSnackbar({
        show: true,
        message: 'Koleksi Berhasil Dihapus',
        sub: `Koleksi "${name}" telah dihapus.`
      });
      setTimeout(() => setSnackbar(null), 4000);

      await fetchFolders();
      await fetchCounts();
    } catch (err: any) {
      alert(`Gagal menghapus koleksi: ${err.message}`);
    } finally {
      setDeletingFolderId(null);
    }
  };

  // Helper & Handlers untuk Manajemen Kategori Tahun
  const handleOpenCreateYear = () => {
    const currentYear = new Date().getFullYear();
    const numericYears = availableYears
      .map(y => (/^\d{4}$/.test(y) ? parseInt(y, 10) : NaN))
      .filter(n => !isNaN(n));
    const nextPossibleYear = numericYears.length > 0 ? Math.max(...numericYears) + 1 : currentYear;
    setNewYearInput(nextPossibleYear.toString());
    setYearModalError('');
    setIsYearModalOpen(true);
  };

  const handleSaveYear = async (e: React.FormEvent) => {
    e.preventDefault();
    setYearModalError('');

    const trimmedCategory = newYearInput.trim();
    if (!trimmedCategory) {
      setYearModalError('Nama kategori atau tahun wajib diisi.');
      return;
    }

    if (/^\d+$/.test(trimmedCategory)) {
      const numYear = parseInt(trimmedCategory, 10);
      if (numYear < 1950 || numYear > 2100) {
        setYearModalError('Jika berupa angka tahun, harus antara 1950 - 2100.');
        return;
      }
    } else if (trimmedCategory.length < 2) {
      setYearModalError('Judul kategori minimal 2 karakter.');
      return;
    }

    const exists = availableYears.some(
      (y) => y.toLowerCase() === trimmedCategory.toLowerCase() || buildCategorySlug(y) === buildCategorySlug(trimmedCategory)
    );
    if (exists) {
      setYearModalError(`Kategori/Tahun "${trimmedCategory}" sudah ada dalam daftar.`);
      return;
    }

    setIsSavingYear(true);
    try {
      let existingCustom: string[] = [];
      try {
        const { data: curSetting } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'custom_years')
          .single();
        if (curSetting?.value) {
          const parsed = JSON.parse(curSetting.value);
          if (Array.isArray(parsed)) existingCustom = parsed.map((v: any) => String(v).trim()).filter(Boolean);
        }
      } catch (e) {
        // Abaikan jika belum ada
      }

      const updatedCustom = sortCategoriesAndYears([...existingCustom, trimmedCategory]);

      const { error } = await supabase
        .from('system_settings')
        .upsert({
          key: 'custom_years',
          value: JSON.stringify(updatedCustom),
        });

      if (error) {
        console.warn('Gagal menyimpan ke system_settings, tetap perbarui local state:', error);
      }

      setAvailableYears(prev => sortCategoriesAndYears([...prev, trimmedCategory]));
      setIsYearModalOpen(false);

      setSnackbar({
        show: true,
        message: 'Kategori / Tahun Berhasil Ditambahkan',
        sub: `"${trimmedCategory}" (slug: /bap/${buildCategorySlug(trimmedCategory)}) kini tersedia.`
      });
      setTimeout(() => setSnackbar(null), 4000);
    } catch (err: any) {
      setYearModalError(err.message || 'Gagal menambahkan kategori/tahun.');
    } finally {
      setIsSavingYear(false);
    }
  };

  const handleDeleteYear = async (year: string) => {
    const count = yearCounts[year] || 0;
    if (count > 0) {
      alert(`Kategori/Tahun "${year}" memiliki ${count} brosur yang masih tersimpan. Pindahkan atau hapus brosur terlebih dahulu untuk menghapus kategori ini.`);
      return;
    }

    if (!confirm(`Hapus kategori/tahun "${year}"?`)) return;

    try {
      let existingCustom: string[] = [];
      try {
        const { data: curSetting } = await supabase
          .from('system_settings')
          .select('value')
          .eq('key', 'custom_years')
          .single();
        if (curSetting?.value) {
          const parsed = JSON.parse(curSetting.value);
          if (Array.isArray(parsed)) existingCustom = parsed.map((v: any) => String(v).trim()).filter(Boolean);
        }
      } catch (e) {}

      const updatedCustom = existingCustom.filter(y => y !== year);

      await supabase
        .from('system_settings')
        .upsert({
          key: 'custom_years',
          value: JSON.stringify(updatedCustom),
        });

      setAvailableYears(prev => prev.filter(y => y !== year));

      setSnackbar({
        show: true,
        message: 'Kategori / Tahun Dihapus',
        sub: `"${year}" telah dihapus dari daftar.`
      });
      setTimeout(() => setSnackbar(null), 4000);
    } catch (err: any) {
      alert(`Gagal menghapus kategori/tahun: ${err.message}`);
    }
  };

  // Handler Quick Assign Folder (Mengubah/menetapkan koleksi brosur secara langsung)
  const handleOpenQuickFolder = (brosur: any) => {
    setQuickFolderBrosur(brosur);
    setQuickSelectedFolderId(brosur.folder_id || '');
  };

  const handleSaveQuickFolder = async () => {
    if (!quickFolderBrosur) return;
    setIsSavingQuickFolder(true);
    try {
      const targetFolderId = quickSelectedFolderId || null;
      const { error } = await supabase
        .from('brosur')
        .update({ folder_id: targetFolderId })
        .eq('id', quickFolderBrosur.id);

      if (error) throw error;

      const selectedFolder = folders.find(f => f.id === targetFolderId);

      setBrosurs(prev => prev.map(b => {
        if (b.id === quickFolderBrosur.id) {
          return {
            ...b,
            folder_id: targetFolderId,
            folders: selectedFolder ? { name: selectedFolder.name } : null,
          };
        }
        return b;
      }));

      setSnackbar({
        show: true,
        message: 'Koleksi Berhasil Diperbarui',
        sub: targetFolderId 
          ? `Brosur ditautkan ke koleksi "${selectedFolder?.name}".`
          : `Brosur dilepas dari koleksi.`
      });
      setTimeout(() => setSnackbar(null), 4000);
      setQuickFolderBrosur(null);
      await fetchCounts();
    } catch (err: any) {
      alert(`Gagal memperbarui koleksi brosur: ${err.message}`);
    } finally {
      setIsSavingQuickFolder(false);
    }
  };

  // Paginasi & Filtering untuk Tab Koleksi
  const filteredKoleksi = useMemo(() => {
    if (!searchKoleksi.trim()) return folders;
    return folders.filter(f => f.name.toLowerCase().includes(searchKoleksi.toLowerCase()));
  }, [folders, searchKoleksi]);

  const totalKoleksiPages = Math.ceil(filteredKoleksi.length / itemsPerKoleksiPage) || 1;
  const paginatedKoleksi = useMemo(() => {
    const start = (pageKoleksi - 1) * itemsPerKoleksiPage;
    return filteredKoleksi.slice(start, start + itemsPerKoleksiPage);
  }, [filteredKoleksi, pageKoleksi]);

  // Paginasi & Filtering untuk Tab Kategori/Tahun
  const filteredTahun = useMemo(() => {
    if (!searchTahun.trim()) return availableYears;
    const q = searchTahun.trim().toLowerCase();
    return availableYears.filter(y =>
      y.toLowerCase().includes(q) || buildCategorySlug(y).includes(q)
    );
  }, [availableYears, searchTahun]);

  const totalTahunPages = Math.ceil(filteredTahun.length / itemsPerTahunPage) || 1;
  const paginatedTahun = useMemo(() => {
    const start = (pageTahun - 1) * itemsPerTahunPage;
    return filteredTahun.slice(start, start + itemsPerTahunPage);
  }, [filteredTahun, pageTahun]);

  const totalBrosurPages = Math.ceil(totalBrosurs / itemsPerPage) || 1;

  // Handle Switch Tab
  const handleTabChange = (tab: 'brosur' | 'koleksi' | 'tahun') => {
    setActiveTab(tab);
    if (tab === 'brosur') {
      router.push('/admin/data-brosur');
    } else if (tab === 'koleksi') {
      router.push('/admin/data-brosur/koleksi');
    } else if (tab === 'tahun') {
      router.push('/admin/data-brosur/kategori/tahun');
    }
  };

  return (
    <div className="w-full space-y-6 animate-in fade-in duration-300 pb-16 relative">
      
      {/* Floating Modern Clean Snackbar Notification */}
      {snackbar?.show && (
        <div className="fixed bottom-6 right-6 z-50 flex items-center gap-3 bg-zinc-900 text-white px-4 py-3.5 rounded-2xl shadow-lg border border-zinc-800 animate-in slide-in-from-bottom-5 duration-200 max-w-md">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 size={18} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white leading-tight">
              {snackbar.message}
            </p>
            {snackbar.sub && (
              <p className="text-[11px] text-zinc-400 mt-0.5 truncate leading-tight">
                {snackbar.sub}
              </p>
            )}
          </div>
          <button
            onClick={() => setSnackbar(null)}
            className="p-1 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Header Clean Gemini */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900 mb-1">
            Database Brosur Ahad Pagi
          </h1>
          <p className="text-zinc-500 text-sm max-w-2xl leading-relaxed">
            Kelola arsip edisi brosur, kategori koleksi tematik, serta edisi tahunan dalam tampilan tabular terstruktur.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-start sm:self-center">
          <Link
            href="/admin/data-brosur/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-medium transition shadow-sm"
          >
            <Plus size={15} />
            <span>Tambah Brosur</span>
          </Link>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* TAB 1: DAFTAR BROSUR (LENGKAP DENGAN FILTER & PAGINASI) */}
      {/* ========================================================================= */}
      {activeTab === 'brosur' && (
        <div className="space-y-4">
          {/* Summary Metric Cards: Status Parsing Hadist */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3">
            <div className="p-3 sm:p-3.5 bg-[#FAFAFA] rounded-2xl flex items-center justify-between border border-zinc-100">
              <div>
                <p className="text-[11px] text-zinc-500 font-medium">Total Brosur</p>
                <p className="text-base sm:text-lg font-bold text-zinc-900 mt-0.5">
                  {metadataLoading && globalTotalBrosurs === 0
                    ? 'Memuat...'
                    : (globalTotalBrosurs || totalBrosurs).toLocaleString('id-ID')}
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-zinc-200/60 text-zinc-700 flex items-center justify-center shrink-0">
                <FileText size={16} />
              </div>
            </div>

            <div 
              onClick={() => { setFilterParsing(filterParsing === 'sudah' ? 'all' : 'sudah'); setCurrentPage(1); }}
              className={`p-3 sm:p-3.5 rounded-2xl flex items-center justify-between cursor-pointer transition border ${
                filterParsing === 'sudah' 
                  ? 'bg-emerald-50/80 border-emerald-300 ring-1 ring-emerald-400' 
                  : 'bg-[#FAFAFA] border-zinc-100 hover:bg-emerald-50/40'
              }`}
              title="Klik untuk memfilter brosur yang sudah diparsing"
            >
              <div>
                <div className="flex items-center gap-1">
                  <p className="text-[11px] text-emerald-700 font-semibold">Sudah Diparsing</p>
                  {filterParsing === 'sudah' && (
                    <span className="text-[9px] font-bold bg-emerald-600 text-white px-1.5 py-0.5 rounded-full">
                      Aktif
                    </span>
                  )}
                </div>
                <p className="text-base sm:text-lg font-bold text-emerald-800 mt-0.5">
                  {metadataLoading && parsingStats.parsedBrosurIds.size === 0 ? (
                    <span className="text-xs font-medium text-emerald-600">Memuat...</span>
                  ) : (
                    <>
                      {parsingStats.parsedBrosurIds.size.toLocaleString('id-ID')}{' '}
                      <span className="text-[11px] font-normal text-emerald-600">
                        ({parsingStats.totalHadist.toLocaleString('id-ID')} hadits)
                      </span>
                    </>
                  )}
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-emerald-100/70 text-emerald-700 flex items-center justify-center shrink-0">
                <BookOpen size={16} />
              </div>
            </div>

            <div 
              onClick={() => { setFilterParsing(filterParsing === 'belum' ? 'all' : 'belum'); setCurrentPage(1); }}
              className={`col-span-2 sm:col-span-1 p-3 sm:p-3.5 rounded-2xl flex items-center justify-between cursor-pointer transition border ${
                filterParsing === 'belum' 
                  ? 'bg-amber-50/80 border-amber-300 ring-1 ring-amber-400' 
                  : 'bg-[#FAFAFA] border-zinc-100 hover:bg-amber-50/40'
              }`}
              title="Klik untuk memfilter brosur yang belum diparsing"
            >
              <div>
                <div className="flex items-center gap-1">
                  <p className="text-[11px] text-amber-700 font-semibold">Belum Diparsing</p>
                  {filterParsing === 'belum' && (
                    <span className="text-[9px] font-bold bg-amber-600 text-white px-1.5 py-0.5 rounded-full">
                      Aktif
                    </span>
                  )}
                </div>
                <p className="text-base sm:text-lg font-bold text-amber-800 mt-0.5">
                  {metadataLoading && globalTotalBrosurs === 0
                    ? 'Memuat...'
                    : Math.max(0, (globalTotalBrosurs || totalBrosurs) - parsingStats.parsedBrosurIds.size).toLocaleString('id-ID')}
                </p>
              </div>
              <div className="w-8 h-8 rounded-xl bg-amber-100/70 text-amber-700 flex items-center justify-center shrink-0">
                <Sparkles size={16} />
              </div>
            </div>
          </div>

          {/* Quick Action: Batch Parsing Baris Halaman Ini */}
          {brosurs.some(b => !b.hadist_brosur || b.hadist_brosur.length === 0) && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3 bg-amber-50/70 border border-amber-200/80 rounded-2xl animate-in fade-in">
              <div className="flex items-center gap-2.5">
                <div className="w-7 h-7 rounded-lg bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <Sparkles size={14} />
                </div>
                <div>
                  <p className="text-xs font-bold text-amber-950">
                    Terdapat {brosurs.filter(b => !b.hadist_brosur || b.hadist_brosur.length === 0).length} brosur di halaman ini yang belum memiliki data hadits.
                  </p>
                  <p className="text-[11px] text-amber-700">
                    Ekstrak dalil matan hadits secara otomatis dengan mesin parser AI & Takhrij internal.
                  </p>
                </div>
              </div>
              <button
                onClick={handleBatchParseCurrentPage}
                disabled={isBatchParsing}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-amber-600 hover:bg-amber-700 active:bg-amber-800 text-white rounded-xl text-xs font-semibold shadow-xs transition disabled:opacity-50 shrink-0 cursor-pointer"
              >
                {isBatchParsing ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Memproses ({batchProgress.current}/{batchProgress.total})...</span>
                  </>
                ) : (
                  <>
                    <Sparkles size={13} />
                    <span>⚡ Parsing Otomatis Halaman Ini</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* BAR FILTER BROSUR (Pencarian, Koleksi, Tahun, Status Parsing, Sort) */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5 bg-[#FAFAFA] p-2.5 sm:p-3 rounded-2xl border border-zinc-200/50">
            <div className="relative flex-1 w-full">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari judul edisi atau nomor brosur..."
                className="w-full bg-white rounded-xl pl-9 pr-4 py-2.5 text-xs text-zinc-900 outline-none focus:ring-1 focus:ring-emerald-500 transition font-medium border border-zinc-200/70"
              />
            </div>

            {/* Dropdown Filters Responsif */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:flex items-center gap-2 w-full lg:w-auto">
              <select
                value={filterFolder}
                onChange={(e) => { setFilterFolder(e.target.value); setCurrentPage(1); }}
                className="bg-white rounded-xl px-3 py-2.5 text-xs font-medium text-zinc-700 outline-none border border-zinc-200/70 w-full"
              >
                <option value="">Semua Koleksi ({folders.length})</option>
                <option value="none">Tanpa Koleksi</option>
                {folders.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>

              <select
                value={filterTahun}
                onChange={(e) => { setFilterTahun(e.target.value); setCurrentPage(1); }}
                className="bg-white rounded-xl px-3 py-2.5 text-xs font-medium text-zinc-700 outline-none border border-zinc-200/70 w-full"
              >
                <option value="">Semua Tahun ({availableYears.length})</option>
                {availableYears.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>

              <select
                value={filterParsing}
                onChange={(e) => { setFilterParsing(e.target.value as any); setCurrentPage(1); }}
                className="bg-white rounded-xl px-3 py-2.5 text-xs font-medium text-zinc-700 outline-none border border-zinc-200/70 w-full"
              >
                <option value="all">Semua Status</option>
                <option value="sudah">Sudah Diparsing</option>
                <option value="belum">Belum Diparsing</option>
              </select>

              <select
                value={sortBy}
                onChange={(e) => { setSortBy(e.target.value); setCurrentPage(1); }}
                className="bg-white rounded-xl px-3 py-2.5 text-xs font-medium text-zinc-700 outline-none border border-zinc-200/70 w-full"
              >
                <option value="terbaru">Terbaru Diupload</option>
                <option value="tahun_desc">Tahun (Terbaru)</option>
                <option value="tahun_asc">Tahun (Terlama)</option>
                <option value="judul_asc">Judul (A-Z)</option>
                <option value="judul_desc">Judul (Z-A)</option>
              </select>

              {/* Tampilkan Jumlah Brosur per Halaman */}
              <select
                value={itemsPerPage}
                onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                className="bg-white rounded-xl px-3 py-2.5 text-xs font-bold text-emerald-800 outline-none border border-zinc-200/70 w-full lg:w-auto cursor-pointer"
                title="Pilih jumlah brosur yang ditampilkan per halaman"
              >
                <option value={10}>10 Brosur / hal</option>
                <option value={20}>20 Brosur / hal</option>
                <option value={50}>50 Brosur / hal</option>
                <option value={100}>100 Brosur / hal</option>
              </select>
            </div>
          </div>

          {/* Active Filter Chips jika sedang disaring */}
          {(filterFolder || filterTahun || filterParsing !== 'all' || searchTerm) && (
            <div className="flex items-center gap-2 flex-wrap text-xs pt-1">
              <span className="text-zinc-400 font-medium text-[11px]">Filter Aktif:</span>
              {filterFolder && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                  <span>Koleksi: {folders.find(f => f.id === filterFolder)?.name || 'Tanpa Koleksi'}</span>
                  <button onClick={() => { setFilterFolder(''); setCurrentPage(1); }} className="hover:text-emerald-950 font-bold ml-0.5">×</button>
                </span>
              )}
              {filterTahun && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                  <span>Tahun: {filterTahun}</span>
                  <button onClick={() => { setFilterTahun(''); setCurrentPage(1); }} className="hover:text-emerald-950 font-bold ml-0.5">×</button>
                </span>
              )}
              {filterParsing !== 'all' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[11px] font-semibold">
                  <span>Status: {filterParsing === 'sudah' ? 'Sudah Diparsing' : 'Belum Diparsing'}</span>
                  <button onClick={() => { setFilterParsing('all'); setCurrentPage(1); }} className="hover:text-emerald-950 font-bold ml-0.5">×</button>
                </span>
              )}
              {searchTerm && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-zinc-200 text-zinc-800 text-[11px] font-semibold">
                  <span>Kata Kunci: "{searchTerm}"</span>
                  <button onClick={() => { setSearch(''); setSearchTerm(''); }} className="hover:text-black font-bold ml-0.5">×</button>
                </span>
              )}
              <button
                onClick={() => {
                  setFilterFolder('');
                  setFilterTahun('');
                  setFilterParsing('all');
                  setSearch('');
                  setSearchTerm('');
                  setCurrentPage(1);
                  router.push('/admin/data-brosur');
                }}
                className="text-xs text-red-600 hover:underline font-semibold ml-1 cursor-pointer"
              >
                Reset Semua
              </button>
            </div>
          )}

          {/* TABEL DATA BROSUR (Gaya /dashboard/hadist/generate) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 pl-4 pr-2 w-12 text-center">#</th>
                    <th className="py-3 px-3 w-24">Tahun</th>
                    <th className="py-3 px-3">Judul Brosur</th>
                    <th className="py-3 px-3 w-48 hidden md:table-cell">Koleksi</th>
                    <th className="py-3 px-3 w-28 text-center">Dalil</th>
                    <th className="py-3 px-3 w-36 text-center">Status</th>
                    <th className="py-3 px-3 w-36 hidden lg:table-cell">Waktu</th>
                    <th className="py-3 pl-3 pr-4 w-44 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400 font-medium">
                        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                        Memuat daftar brosur...
                      </td>
                    </tr>
                  ) : brosurs.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-12 text-center text-slate-400">
                        Tidak ada brosur yang cocok dengan filter.
                      </td>
                    </tr>
                  ) : (
                    brosurs.map((b, idx) => {
                      const rowNum = (currentPage - 1) * itemsPerPage + idx + 1;
                      const hadistCount = parsingStats.hadistCountMap[b.id] ?? (b.hadist_brosur?.length || 0);
                      const isParsed = hadistCount > 0;
                      const isDeleting = deletingId === b.id;

                      return (
                        <tr key={b.id} className="hover:bg-slate-50/80 transition-colors group">
                          <td className="py-3 pl-4 pr-2 text-center text-slate-400 font-mono text-[11px]">
                            {rowNum}
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                if (b.tahun) {
                                  setFilterTahun(b.tahun.toString());
                                  setCurrentPage(1);
                                  router.push(`/admin/data-brosur?tahun=${b.tahun}`);
                                }
                              }}
                              className="font-bold text-slate-700 hover:text-emerald-700 transition cursor-pointer"
                              title={b.tahun ? `Filter tahun ${b.tahun}` : 'Tahun belum ditentukan'}
                            >
                              {b.tahun || '—'}
                            </button>
                          </td>

                          <td className="py-3 px-3">
                            <Link
                              href={`/admin/data-brosur/edit/${b.id}`}
                              prefetch={false}
                              className="font-bold text-slate-900 hover:text-emerald-700 hover:underline line-clamp-1"
                            >
                              {b.judul || 'Tanpa Judul'}
                            </Link>
                            {b.slug && (
                              <p className="text-[10px] font-mono text-slate-400 truncate max-w-xl mt-0.5">
                                /{b.slug}
                              </p>
                            )}
                          </td>

                          <td className="py-3 px-3 hidden md:table-cell">
                            {b.folders?.name ? (
                              <div className="inline-flex items-center gap-1 rounded bg-slate-100 px-2 py-0.5 max-w-[170px]">
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (b.folder_id) {
                                      setFilterFolder(b.folder_id);
                                      setCurrentPage(1);
                                      router.push(`/admin/data-brosur?folder=${b.folder_id}`);
                                    }
                                  }}
                                  className="text-[11px] font-medium text-slate-700 hover:text-emerald-700 truncate cursor-pointer"
                                  title={`Filter koleksi ${b.folders.name}`}
                                >
                                  {b.folders.name}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenQuickFolder(b)}
                                  className="text-slate-400 hover:text-emerald-700 p-0.5 transition cursor-pointer shrink-0"
                                  title="Ubah koleksi"
                                >
                                  <Edit2 size={10} />
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleOpenQuickFolder(b)}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-emerald-700 bg-white border border-dashed border-slate-300 hover:border-emerald-400 px-2 py-0.5 rounded transition cursor-pointer"
                              >
                                <Plus size={10} />
                                <span>Pilih Koleksi</span>
                              </button>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {hadistCount > 0 ? (
                              <Link
                                href={`/admin/hadist?brosur_id=${b.id}`}
                                prefetch={false}
                                className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[11px] hover:bg-blue-100 transition"
                              >
                                {hadistCount} dalil
                              </Link>
                            ) : (
                              <span className="text-slate-400 font-medium">0</span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {isParsed ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 size={11} />
                                <span>Ter-ekstrak</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                                <span>Belum Parsing</span>
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 hidden lg:table-cell whitespace-nowrap">
                            {(() => {
                              const timeInfo = formatBrosurTime(b.created_at, b.updated_at);
                              if (!timeInfo) return <span className="text-slate-300">—</span>;
                              return (
                                <div title={timeInfo.tooltip} className="leading-tight">
                                  <div className="flex items-center gap-1.5">
                                    <span
                                      className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide ${
                                        timeInfo.isEdited
                                          ? 'bg-amber-50 text-amber-700 border border-amber-200/80'
                                          : 'bg-slate-100 text-slate-600'
                                      }`}
                                    >
                                      {timeInfo.badge}
                                    </span>
                                    <span className="text-[11px] font-bold text-slate-700 font-mono">
                                      {timeInfo.timeText}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-slate-400 mt-0.5">
                                    {timeInfo.dateText}
                                  </p>
                                </div>
                              );
                            })()}
                          </td>

                          <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => handleParseSingleBrosur(b.id, b.judul, isParsed)}
                                disabled={parsingBrosurId === b.id || isBatchParsing}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-emerald-700 transition inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                                title={isParsed ? 'Parsing ulang hadits' : 'Ekstrak hadits'}
                              >
                                {parsingBrosurId === b.id ? (
                                  <Loader2 size={12} className="animate-spin text-amber-600" />
                                ) : isParsed ? (
                                  <RefreshCw size={12} />
                                ) : (
                                  <Sparkles size={12} className="text-amber-600" />
                                )}
                                <span className="hidden xl:inline">{isParsed ? 'Re-Parse' : 'Parse'}</span>
                              </button>
                              <Link
                                href={`/bap/${b.tahun || '2026'}/${b.slug || b.id}`}
                                prefetch={false}
                                target="_blank"
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-emerald-700 transition"
                                title="Lihat Pratinjau Publik"
                              >
                                <ArrowUpRight size={13} />
                              </Link>
                              <Link
                                href={`/admin/data-brosur/edit/${b.id}`}
                                prefetch={false}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-emerald-700 transition"
                                title="Edit Brosur"
                              >
                                <Edit2 size={13} />
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleDeleteBrosur(b.id, b.judul)}
                                disabled={isDeleting}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition disabled:opacity-50 cursor-pointer"
                                title="Hapus Brosur"
                              >
                                {isDeleting ? <Loader2 size={13} className="animate-spin text-rose-500" /> : <Trash2 size={13} />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {/* Footer Pagination Brosur (Menyatu dalam Card Tabel) */}
            {!loading && (totalBrosurPages > 1 || totalBrosurs > 0) && (
              <div className="p-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                <div className="flex items-center gap-3">
                  <span>
                    Menampilkan <strong className="text-slate-700">{brosurs.length === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1}–{Math.min(currentPage * itemsPerPage, totalBrosurs)}</strong> dari <strong className="text-slate-700">{totalBrosurs.toLocaleString('id-ID')}</strong> brosur
                  </span>
                  <select
                    value={itemsPerPage}
                    onChange={(e) => { setItemsPerPage(Number(e.target.value)); setCurrentPage(1); }}
                    className="bg-white border border-slate-200 rounded-md px-2 py-1 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <option value={10}>10 / hal</option>
                    <option value={20}>20 / hal</option>
                    <option value={50}>50 / hal</option>
                    <option value={100}>100 / hal</option>
                  </select>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <span className="px-3 py-1.5 font-bold text-slate-700 bg-white border border-slate-200 rounded-lg">
                    {currentPage} / {Math.max(1, totalBrosurPages)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setCurrentPage(p => Math.min(totalBrosurPages, p + 1))}
                    disabled={currentPage >= totalBrosurPages}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 2: KOLEKSI TEMATIK (TABULAR LISTVIEW + FILTER + PAGINASI) */}
      {/* ========================================================================= */}
      {activeTab === 'koleksi' && (
        <div className="space-y-5 animate-in fade-in duration-200">
          
          {/* Header Filter Koleksi & Tambah Koleksi */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#FAFAFA] p-3 rounded-2xl border border-zinc-200/50">
            <div className="flex items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchKoleksi}
                  onChange={(e) => { setSearchKoleksi(e.target.value); setPageKoleksi(1); }}
                  placeholder="Cari nama koleksi tematik..."
                  className="w-full bg-white rounded-xl pl-9 pr-4 py-2.5 text-xs text-zinc-900 outline-none focus:ring-1 focus:ring-emerald-500 transition font-medium border border-zinc-200/70"
                />
              </div>

              <div className="hidden sm:block text-xs text-zinc-500 font-medium whitespace-nowrap">
                Total <span className="font-bold text-zinc-800">{filteredKoleksi.length}</span> koleksi
              </div>
            </div>

            <button
              onClick={handleOpenCreateFolder}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-xs hover:shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus size={15} />
              <span>Tambah Koleksi</span>
            </button>
          </div>

          {/* Tabel Koleksi Tematik (Gaya /dashboard/hadist/generate) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 pl-4 pr-2 w-12 text-center">#</th>
                    <th className="py-3 px-3">Nama Koleksi &amp; Slug</th>
                    <th className="py-3 px-3 w-32 text-center">Status</th>
                    <th className="py-3 px-3 w-48">Urutan Publik</th>
                    <th className="py-3 px-3 w-32 text-center">Brosur</th>
                    <th className="py-3 pl-3 pr-4 w-44 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {metadataLoading ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400 font-medium">
                        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                        Memuat koleksi tematik...
                      </td>
                    </tr>
                  ) : paginatedKoleksi.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-slate-400">
                        {searchKoleksi
                          ? `Tidak ada koleksi yang cocok dengan pencarian "${searchKoleksi}".`
                          : 'Belum ada koleksi tematik.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedKoleksi.map((f, idx) => {
                      const rowNum = (pageKoleksi - 1) * itemsPerKoleksiPage + idx + 1;
                      const count = folderCounts[f.id] || 0;
                      const isDeleting = deletingFolderId === f.id;
                      const isCurrentlyDisabled = disabledFolders.includes(f.slug) || disabledFolders.includes(f.id);
                      const isToggling = isTogglingFolderId === f.id;

                      return (
                        <tr
                          key={f.id}
                          className={`hover:bg-slate-50/80 transition-colors group ${isCurrentlyDisabled ? 'opacity-80' : ''}`}
                        >
                          <td className="py-3 pl-4 pr-2 text-center text-slate-400 font-mono text-[11px]">
                            {rowNum}
                          </td>

                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-slate-900 group-hover:text-emerald-700 transition">
                                {f.name}
                              </span>
                              <Link
                                href={`/koleksi/${f.slug || f.id}`}
                                prefetch={false}
                                target="_blank"
                                className={`text-[10px] font-mono inline-flex items-center gap-0.5 hover:underline ${
                                  isCurrentlyDisabled ? 'text-slate-400 line-through' : 'text-emerald-700'
                                }`}
                              >
                                <span>/{f.slug || f.id.slice(0, 8)}</span>
                                <ArrowUpRight size={10} />
                              </Link>
                            </div>
                            <p className="text-[11px] text-slate-400 line-clamp-1 mt-0.5">
                              {f.description || 'Koleksi Arsip Tematik Brosur Ahad Pagi'}
                            </p>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => handleToggleFolderVisibility(f)}
                              disabled={isToggling}
                              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full transition cursor-pointer border ${
                                isCurrentlyDisabled
                                  ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                                  : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                              }`}
                            >
                              {isToggling ? (
                                <Loader2 size={11} className="animate-spin text-slate-500" />
                              ) : isCurrentlyDisabled ? (
                                <EyeOff size={11} className="text-rose-600" />
                              ) : (
                                <Eye size={11} className="text-emerald-700" />
                              )}
                              <span>{isCurrentlyDisabled ? 'Nonaktif' : 'Aktif'}</span>
                            </button>
                          </td>

                          <td className="py-3 px-3 whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              {isSavingSortFolderId === f.id && (
                                <Loader2 size={12} className="animate-spin text-emerald-700 shrink-0" />
                              )}
                              <select
                                value={resolveFolderSortMode(folderSortPrefs, f)}
                                disabled={isSavingSortFolderId === f.id}
                                onChange={(e) =>
                                  persistFolderSortMode(f, e.target.value as FolderSortMode)
                                }
                                aria-label={`Urutan brosur untuk ${f.name}`}
                                className="text-[11px] font-semibold text-slate-700 bg-white border border-slate-200 hover:border-emerald-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 cursor-pointer"
                              >
                                <option value="default">Default (Tahun Terbaru)</option>
                                <option value="title_asc">By Judul: A → Z</option>
                                <option value="title_desc">By Judul: Z → A</option>
                              </select>
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                const mode = resolveFolderSortMode(folderSortPrefs, f);
                                setFilterFolder(f.id);
                                setFilterTahun('');
                                setSortBy(
                                  mode === 'title_asc'
                                    ? 'judul_asc'
                                    : mode === 'title_desc'
                                      ? 'judul_desc'
                                      : 'tahun_desc'
                                );
                                setActiveTab('brosur');
                                setCurrentPage(1);
                                router.push(`/admin/data-brosur?folder=${f.id}`);
                              }}
                              className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 font-bold text-[11px] transition cursor-pointer"
                            >
                              {count} brosur
                            </button>
                          </td>

                          <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Link
                                href={`/admin/data-brosur/new?folder=${f.id}`}
                                prefetch={false}
                                title={`Tambah brosur baru ke koleksi ${f.name}`}
                                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 hover:text-emerald-700 transition inline-flex items-center gap-1"
                              >
                                <Plus size={12} />
                                <span>Brosur</span>
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleOpenEditFolder(f)}
                                title="Edit Koleksi"
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-emerald-700 transition cursor-pointer"
                              >
                                <Edit2 size={13} />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteFolder(f.id, f.name, count)}
                                disabled={isDeleting}
                                title="Hapus Koleksi"
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition disabled:opacity-40 cursor-pointer"
                              >
                                {isDeleting ? <Loader2 size={13} className="animate-spin text-rose-600" /> : <Trash2 size={13} />}
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {!metadataLoading && filteredKoleksi.length > 0 && (
              <div className="p-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                <span>
                  Menampilkan <strong className="text-slate-700">{(pageKoleksi - 1) * itemsPerKoleksiPage + 1}–{Math.min(pageKoleksi * itemsPerKoleksiPage, filteredKoleksi.length)}</strong> dari <strong className="text-slate-700">{filteredKoleksi.length}</strong> koleksi
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setPageKoleksi(p => Math.max(1, p - 1))}
                    disabled={pageKoleksi === 1}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <span className="px-3 py-1.5 font-bold text-slate-700 bg-white border border-slate-200 rounded-lg">
                    {pageKoleksi} / {Math.max(1, totalKoleksiPages)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setPageKoleksi(p => Math.min(totalKoleksiPages, p + 1))}
                    disabled={pageKoleksi >= totalKoleksiPages}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* TAB 3: KATEGORI / TAHUN (LIST VIEW + SLUG + FILTER + PAGINASI) */}
      {/* ========================================================================= */}
      {activeTab === 'tahun' && (
        <div className="space-y-4 animate-in fade-in duration-200">
          
          {/* Header Filter Kategori/Tahun & Tambah */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-[#FAFAFA] p-3 rounded-2xl border border-zinc-200/50">
            <div className="flex items-center gap-3 flex-1">
              <div className="relative flex-1 max-w-md">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400" />
                <input
                  type="text"
                  value={searchTahun}
                  onChange={(e) => { setSearchTahun(e.target.value); updatePageTahun(1); }}
                  placeholder="Cari tahun atau judul kategori (misal: 2026, Ramadhan)..."
                  className="w-full bg-white rounded-xl pl-9 pr-4 py-2.5 text-xs text-zinc-900 outline-none focus:ring-1 focus:ring-emerald-500 transition font-medium border border-zinc-200/70"
                />
              </div>

              <div className="hidden sm:flex items-center gap-2 text-xs text-zinc-500 font-medium whitespace-nowrap">
                <span>
                  Total <span className="font-bold text-zinc-800">{filteredTahun.length}</span> kategori/tahun
                </span>
                <span className="text-zinc-300">•</span>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/80 text-[11px] font-bold">
                  <BookOpen size={12} className="text-emerald-700 shrink-0" />
                  {metadataLoading ? 'Memuat...' : `${parsingStats.totalHadist.toLocaleString('id-ID')} hadits/ayat tertanam di DB`}
                </span>
              </div>
            </div>

            <button
              onClick={handleOpenCreateYear}
              className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-semibold shadow-xs hover:shadow-sm transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus size={15} />
              <span>Tambah Kategori / Tahun</span>
            </button>
          </div>

          {/* Tabel Kategori / Tahun (Akurat, Persentase Parsing, Estimasi & Aksi Ringkas) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    <th className="py-3 pl-4 pr-2 w-12 text-center">#</th>
                    <th className="py-3 px-3">Kategori / Tahun</th>
                    <th className="py-3 px-3 w-28 text-center">Total</th>
                    <th className="py-3 px-3 w-36 text-center">Dalil Tertanam</th>
                    <th className="py-3 px-3 w-56">Progress Parsing</th>
                    <th className="py-3 px-3 w-44">Estimasi Parsing</th>
                    <th className="py-3 pl-3 pr-4 w-36 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {metadataLoading ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400 font-medium">
                        <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                        Memuat kategori &amp; tahun...
                      </td>
                    </tr>
                  ) : paginatedTahun.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-slate-400">
                        {searchTahun
                          ? `Tidak ada kategori atau tahun yang cocok dengan pencarian "${searchTahun}".`
                          : 'Belum ada kategori atau tahun terdaftar.'}
                      </td>
                    </tr>
                  ) : (
                    paginatedTahun.map((year, idx) => {
                      const rowNum = (pageTahun - 1) * itemsPerTahunPage + idx + 1;
                      const count = yearCounts[year] || 0;
                      const idsInYear = yearBrosurIdsMap[year] || [];
                      const parsedCount = idsInYear.reduce(
                        (acc, id) => (parsingStats.parsedBrosurIds.has(id) ? acc + 1 : acc),
                        0
                      );
                      const totalDalil = idsInYear.reduce(
                        (acc, id) => acc + (parsingStats.hadistCountMap[id] || 0),
                        0
                      );
                      const unparsedCount = Math.max(0, count - parsedCount);
                      const pct = count > 0 ? Math.round((parsedCount / count) * 100) : 0;
                      const estSeconds = unparsedCount * 3; // ~3 detik/brosur DeepSeek AI
                      const estLabel =
                        estSeconds < 60
                          ? `~${estSeconds} dtk`
                          : estSeconds < 3600
                            ? `~${Math.ceil(estSeconds / 60)} mnt`
                            : `~${Math.floor(estSeconds / 3600)}j ${Math.ceil((estSeconds % 3600) / 60)}m`;
                      const isNumericYear = /^\d{4}$/.test(year);
                      const catSlug = buildCategorySlug(year);

                      return (
                        <tr key={year} className="hover:bg-slate-50/80 transition-colors group">
                          <td className="py-3 pl-4 pr-2 text-center text-slate-400 font-mono text-[11px]">
                            {rowNum}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2 flex-wrap">
                              <Link
                                href={`/admin/data-brosur/kategori/tahun/${encodeURIComponent(year)}`}
                                prefetch={false}
                                className="font-bold text-slate-900 hover:text-emerald-700 hover:underline transition"
                              >
                                {isNumericYear ? `Tahun ${year}` : year}
                              </Link>
                              <Link
                                href={`/bap/${catSlug}`}
                                prefetch={false}
                                target="_blank"
                                className="inline-flex items-center gap-0.5 font-mono text-[10px] text-slate-400 hover:text-emerald-700 hover:underline"
                                title={`Buka halaman publik /bap/${catSlug}`}
                              >
                                <span>/bap/{catSlug}</span>
                                <ArrowUpRight size={10} />
                              </Link>
                            </div>
                            <div className="text-[11px] text-slate-400">
                              {isNumericYear ? 'Edisi Tahunan' : 'Kategori Teks'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {count > 0 ? (
                              <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-bold text-[11px]">
                                {count} edisi
                              </span>
                            ) : (
                              <span className="text-slate-400 font-medium">0</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center whitespace-nowrap">
                            {totalDalil > 0 ? (
                              <Link
                                href={`/admin/data-brosur/generate?tahun=${encodeURIComponent(year)}`}
                                prefetch={false}
                                className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 font-bold text-[11px] transition"
                                title={`${totalDalil.toLocaleString('id-ID')} hadits/ayat tertanam di DB untuk ${year}`}
                              >
                                {totalDalil.toLocaleString('id-ID')} dalil
                              </Link>
                            ) : (
                              <span className="text-slate-400 font-medium">0</span>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {count === 0 ? (
                              <span className="text-[11px] text-slate-400">—</span>
                            ) : (
                              <div className="space-y-1 max-w-[200px]">
                                <div className="flex items-center justify-between text-[11px]">
                                  <span
                                    className={`font-bold ${
                                      pct === 100
                                        ? 'text-emerald-700'
                                        : pct > 0
                                          ? 'text-slate-800'
                                          : 'text-amber-700'
                                    }`}
                                  >
                                    {pct}%
                                  </span>
                                  <span className="text-[10px] text-slate-500">
                                    {parsedCount} sudah • {unparsedCount} belum
                                  </span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full transition-all ${
                                      pct === 100
                                        ? 'bg-emerald-500'
                                        : pct > 0
                                          ? 'bg-emerald-500/80'
                                          : 'bg-amber-400/60'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 whitespace-nowrap">
                            {count === 0 ? (
                              <span className="text-[11px] text-slate-400">—</span>
                            ) : unparsedCount === 0 ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 size={11} />
                                <span>Sudah Lengkap</span>
                              </span>
                            ) : (
                              <div>
                                <span
                                  className="inline-flex items-center gap-1 font-bold text-amber-800 text-[11px]"
                                  title="Estimasi durasi DeepSeek AI (~3 dtk/brosur). Mode Regex Lokal lebih cepat (<1 dtk/brosur)."
                                >
                                  <Sparkles size={11} className="text-amber-600 shrink-0" />
                                  <span>{estLabel} (AI)</span>
                                </span>
                                <p className="text-[10px] text-slate-400">
                                  {unparsedCount} brosur tersisa
                                </p>
                              </div>
                            )}
                          </td>
                          <td className="py-3 pl-3 pr-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1">
                              <Link
                                href={`/admin/data-brosur/kategori/tahun/${encodeURIComponent(year)}`}
                                prefetch={false}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 hover:bg-emerald-100 text-[11px] font-bold transition"
                                title={`Buka detail tabular & perbandingan parsing ${year}`}
                              >
                                <Eye size={12} />
                                <span>Detail</span>
                              </Link>

                              {count > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setGenerateModalTarget({
                                      year,
                                      totalCount: count,
                                      unparsedCount,
                                    })
                                  }
                                  title={
                                    unparsedCount > 0
                                      ? `Ekstrak AI ${unparsedCount} brosur tersisa di ${year}`
                                      : `Buka AI Generator untuk ${year}`
                                  }
                                  className={`p-1.5 rounded-lg border transition cursor-pointer ${
                                    unparsedCount > 0
                                      ? 'bg-amber-50 border-amber-200 text-amber-700 hover:bg-amber-100'
                                      : 'bg-white border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-emerald-700'
                                  }`}
                                >
                                  <Sparkles size={13} />
                                </button>
                              )}

                              <Link
                                href={`/admin/data-brosur/new?tahun=${encodeURIComponent(year)}`}
                                prefetch={false}
                                title={`Tambah brosur baru ke ${year}`}
                                className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-emerald-700 transition"
                              >
                                <Plus size={13} />
                              </Link>

                              {count === 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteYear(year)}
                                  title="Hapus Kategori/Tahun Kosong"
                                  className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-500 hover:bg-rose-50 hover:text-rose-600 hover:border-rose-200 transition cursor-pointer"
                                >
                                  <Trash2 size={13} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {!metadataLoading && filteredTahun.length > 0 && (
              <div className="p-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
                <span>
                  Menampilkan <strong className="text-slate-700">{(pageTahun - 1) * itemsPerTahunPage + 1}–{Math.min(pageTahun * itemsPerTahunPage, filteredTahun.length)}</strong> dari <strong className="text-slate-700">{filteredTahun.length}</strong> kategori/tahun
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => updatePageTahun(Math.max(1, pageTahun - 1))}
                    disabled={pageTahun === 1}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    <ChevronLeft size={14} /> Prev
                  </button>
                  <span className="px-3 py-1.5 font-bold text-slate-700 bg-white border border-slate-200 rounded-lg">
                    {pageTahun} / {Math.max(1, totalTahunPages)}
                  </span>
                  <button
                    type="button"
                    onClick={() => updatePageTahun(Math.min(totalTahunPages, pageTahun + 1))}
                    disabled={pageTahun >= totalTahunPages}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 transition flex items-center gap-1 font-semibold cursor-pointer"
                  >
                    Next <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DIALOG: TAMBAH / EDIT KOLEKSI TEMATIK */}
      {/* ========================================================================= */}
      {isFolderModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full border border-zinc-200/80 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4.5 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100/70 text-emerald-800 flex items-center justify-center">
                  <FolderArchive size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    {editingFolder ? 'Edit Koleksi Tematik' : 'Tambah Koleksi Baru'}
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    {editingFolder ? 'Perbarui informasi kategori koleksi' : 'Buat kategori arsip untuk mengelompokkan brosur'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsFolderModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveFolder} className="p-6 space-y-4">
              {folderModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs font-medium">
                  {folderModalError}
                </div>
              )}

              {/* Input Nama Koleksi */}
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                  Nama Koleksi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={folderName}
                  onChange={(e) => handleFolderNameChange(e.target.value)}
                  placeholder="Contoh: Kajian Ramadhan, Muamalah, Fiqih..."
                  className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                />
              </div>

              {/* Input Slug URL */}
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                  Slug URL <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-mono text-zinc-400">
                    koleksi/
                  </span>
                  <input
                    type="text"
                    required
                    value={folderSlug}
                    onChange={(e) => {
                      setFolderSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                      setFolderSlugTouched(true);
                    }}
                    placeholder="kajian-ramadhan"
                    className="w-full pl-18 pr-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-mono text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition"
                  />
                </div>
                <p className="text-[10px] text-zinc-400 mt-1">
                  Digunakan untuk URL filter brosur. Hanya huruf kecil, angka, dan strip (-).
                </p>
              </div>

              {/* Input Deskripsi */}
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                  Deskripsi <span className="text-zinc-400 font-normal">(Opsional)</span>
                </label>
                <textarea
                  rows={3}
                  value={folderDesc}
                  onChange={(e) => setFolderDesc(e.target.value)}
                  placeholder="Ringkasan topik atau tema brosur dalam koleksi ini..."
                  className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition resize-none"
                />
              </div>

              {/* Pilihan Urutan Judul (Web & Flutter) */}
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                  Urutan Daftar di Web &amp; Flutter
                </label>
                <select
                  value={folderSortModeInput}
                  onChange={(e) => setFolderSortModeInput(e.target.value as FolderSortMode)}
                  className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-semibold text-zinc-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition cursor-pointer"
                >
                  <option value="default">Default (Tahun Terbaru, lalu Judul A → Z)</option>
                  <option value="title_asc">By Judul: Ascending (A → Z)</option>
                  <option value="title_desc">By Judul: Descending (Z → A)</option>
                </select>
                <p className="text-[10px] text-zinc-400 mt-1">
                  Pengaturan ini otomatis menyelaraskan urutan item (termasuk Notulensi) pada Web dan aplikasi Flutter.
                </p>
              </div>

              {/* Opsi Enable / Disable Visibilitas Koleksi di Publik */}
              <div className="p-3 bg-zinc-50 rounded-xl border border-zinc-200/70 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-bold text-zinc-800 block">
                    Visibilitas Publik (Aktifkan Koleksi)
                  </span>
                  <span className="text-[11px] text-zinc-500 block leading-tight mt-0.5">
                    Jika diaktifkan, koleksi akan muncul di halaman publik (/koleksi/{folderSlug || 'slug'}), Sidebar Web, & Flutter.
                  </span>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={folderIsEnabled}
                    onChange={(e) => setFolderIsEnabled(e.target.checked)}
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-zinc-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-zinc-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                </label>
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsFolderModalOpen(false)}
                  disabled={isSavingFolder}
                  className="px-4 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingFolder}
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  {isSavingFolder ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>{editingFolder ? 'Simpan Perubahan' : 'Tambah Koleksi'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DIALOG: TAMBAH KATEGORI TAHUN */}
      {/* ========================================================================= */}
      {isYearModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-sm w-full border border-zinc-200/80 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Header */}
            <div className="px-6 py-4.5 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100/70 text-emerald-800 flex items-center justify-center">
                  <Calendar size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Tambah Kategori / Tahun
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Bisa berupa angka tahun atau judul kategori teks
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsYearModalOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveYear} className="p-6 space-y-4">
              {yearModalError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 text-xs font-medium">
                  {yearModalError}
                </div>
              )}

              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                  Tahun atau Judul Kategori <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={newYearInput}
                  onChange={(e) => setNewYearInput(e.target.value)}
                  placeholder="Misal: 2027 atau Kajian Ramadhan"
                  className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition font-medium"
                />
                {newYearInput.trim() && (
                  <p className="text-[11px] text-emerald-700 mt-1.5 font-mono bg-emerald-50/70 px-2.5 py-1 rounded-lg">
                    Slug URL: /bap/{buildCategorySlug(newYearInput)}
                  </p>
                )}
                <p className="text-[10px] text-zinc-400 mt-1">
                  Masukkan 4 digit tahun (contoh: 2026) atau judul kategori bebas (contoh: Kajian Ramadhan).
                </p>
              </div>

              {/* Modal Actions */}
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsYearModalOpen(false)}
                  disabled={isSavingYear}
                  className="px-4 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSavingYear}
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  {isSavingYear ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL DIALOG: QUICK SET/UBAH KOLEKSI TEMATIK BROSUR */}
      {/* ========================================================================= */}
      {quickFolderBrosur && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white rounded-3xl max-w-md w-full border border-zinc-200/80 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Header */}
            <div className="px-6 py-4.5 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-emerald-100/70 text-emerald-800 flex items-center justify-center">
                  <FolderArchive size={17} />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-zinc-900">
                    Atur Koleksi Tematik
                  </h3>
                  <p className="text-[11px] text-zinc-500">
                    Tautkan brosur ke dalam tema koleksi
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setQuickFolderBrosur(null)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 hover:bg-zinc-100 transition cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>

            {/* Content */}
            <div className="p-6 space-y-4">
              {/* Info Brosur */}
              <div className="p-3.5 bg-zinc-50 rounded-2xl border border-zinc-200/60">
                <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-wider block mb-1">
                  Brosur Terpilih (Tahun {quickFolderBrosur.tahun || '—'})
                </span>
                <p className="text-xs font-semibold text-zinc-900 leading-snug line-clamp-2">
                  {quickFolderBrosur.judul}
                </p>
              </div>

              {/* Pilihan Koleksi */}
              <div>
                <label className="block text-xs font-bold text-zinc-700 mb-1.5">
                  Pilih Koleksi Tematik
                </label>
                <select
                  value={quickSelectedFolderId}
                  onChange={(e) => setQuickSelectedFolderId(e.target.value)}
                  className="w-full px-3.5 py-2.5 bg-zinc-50 border border-zinc-200 rounded-xl text-xs font-medium text-zinc-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition cursor-pointer"
                >
                  <option value="">-- Tanpa Koleksi (Lepaskan) --</option>
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} {f.description ? `— ${f.description}` : ''}
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-zinc-400 mt-1.5">
                  Brosur akan dikelompokkan ke dalam tema yang Anda pilih dan langsung terlihat di Sidebar Web & Aplikasi Flutter.
                </p>
              </div>

              {/* Actions */}
              <div className="pt-2 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setQuickFolderBrosur(null)}
                  disabled={isSavingQuickFolder}
                  className="px-4 py-2.5 rounded-xl border border-zinc-200 text-xs font-semibold text-zinc-600 hover:bg-zinc-50 transition cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleSaveQuickFolder}
                  disabled={isSavingQuickFolder}
                  className="px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white rounded-xl text-xs font-semibold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                >
                  {isSavingQuickFolder ? (
                    <>
                      <Loader2 size={13} className="animate-spin" />
                      <span>Menyimpan...</span>
                    </>
                  ) : (
                    <span>Simpan Koleksi</span>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Floating Batch Parsing Progress Notification */}
      {isBatchParsing && (
        <div className="fixed bottom-6 right-6 z-50 bg-white border border-amber-200 rounded-3xl p-4 shadow-2xl max-w-sm w-full animate-in slide-in-from-bottom-5">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Loader2 size={18} className="animate-spin" />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-bold text-zinc-900 truncate">
                Memproses {batchProgress.current} dari {batchProgress.total} Brosur...
              </h4>
              <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                {batchProgress.currentTitle}
              </p>
            </div>
          </div>
          <div className="mt-3 w-full bg-zinc-100 h-1.5 rounded-full overflow-hidden">
            <div 
              className="bg-amber-500 h-full transition-all duration-300 rounded-full"
              style={{ width: `${(batchProgress.current / Math.max(1, batchProgress.total)) * 100}%` }}
            />
          </div>
        </div>
      )}

      {generateModalTarget && (
        <CategoryGeneratePipModal
          year={generateModalTarget.year}
          totalCount={generateModalTarget.totalCount}
          unparsedCount={generateModalTarget.unparsedCount}
          parsedIds={parsingStats.parsedBrosurIds}
          onClose={() => setGenerateModalTarget(null)}
          onCompleted={() => {
            fetchCounts();
            fetchParsingStats();
          }}
        />
      )}
    </div>
  );
}

