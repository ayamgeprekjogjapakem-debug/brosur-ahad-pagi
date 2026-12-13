'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  Book,
  BookOpenCheck,
  Search,
  Loader2,
  ArrowLeft,
  Eye,
  Filter,
  FileText,
  Sparkles,
  RefreshCw,
  Edit3,
  CheckCircle2,
  X,
  Square,
  ChevronLeft,
  ChevronRight,
  Database,
  Bell,
  Trash2,
} from 'lucide-react';
import { KITAB_CATALOG } from '@/utils/kitabCatalog';
import {
  HadistPushNotifResult,
  HadistSyncChangeKind,
  sendHadistSyncPushNotification,
} from '@/utils/hadistPushNotif';
import { showSnackbar } from '@/utils/snackbar';

interface RelatedBrosur {
  id: string;
  judul: string;
  tahun: number | null;
  slug: string | null;
  item_count: number;
}

interface KelompokOption {
  id: string;
  nama_kelompok: string;
  warna_badge?: string | null;
}

export default function DetailKitabPage() {
  const { slug } = useParams();
  const slugStr = decodeURIComponent(String(slug || '')).toLowerCase().trim();
  const isQuranPage = slugStr === 'al-quran' || slugStr === 'alquran' || slugStr === 'quran';

  // Common metadata
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalFiltered, setTotalFiltered] = useState(0);
  const [kelompokOptions, setKelompokOptions] = useState<KelompokOption[]>([]);
  const [selectedKelompokFilter, setSelectedKelompokFilter] = useState('all');
  const [relatedBrosurs, setRelatedBrosurs] = useState<RelatedBrosur[]>([]);

  // Standard Kitab State
  const [kitabMeta, setKitabMeta] = useState<any>(null);
  const [hadistItems, setHadistItems] = useState<any[]>([]);
  const [availableJuz, setAvailableJuz] = useState<number[]>([]);
  const [selectedJuz, setSelectedJuz] = useState('');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  // Al-Qur'an Komplit State
  const [surahs, setSurahs] = useState<any[]>([]);
  const [activeSurahId, setActiveSurahId] = useState<number>(1);
  const [activeSurahInfo, setActiveSurahInfo] = useState<any>(null);
  const [ayats, setAyats] = useState<any[]>([]);
  const [quranMode, setQuranMode] = useState<'complete' | 'brosur_only'>('complete');
  const [quranStats, setQuranStats] = useState<any>(null);
  const [unmappedQuranItems, setUnmappedQuranItems] = useState<any[]>([]);
  const [seedingQuran, setSeedingQuran] = useState(false);

  // Reverse Brosur → Re-Generate DeepSeek State
  const [showReverseModal, setShowReverseModal] = useState(false);
  const [runningDeepSeekIds, setRunningDeepSeekIds] = useState<Set<string>>(new Set());
  const [batchRegenState, setBatchRegenState] = useState<{
    running: boolean;
    current: number;
    total: number;
    label: string;
    succeeded: number;
    failed: number;
  }>({ running: false, current: 0, total: 0, label: '', succeeded: 0, failed: 0 });
  const cancelBatchRef = useRef(false);

  // Push Notifikasi Flutter (hadits_update -> UpdateBrosurScreenV2) & Delete State
  const [notifyFlutterUsers, setNotifyFlutterUsers] = useState(true);
  const [pushNotifBanner, setPushNotifBanner] = useState<HadistPushNotifResult | null>(null);
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set());

  // Quick Edit / Bulk Adjust Modal State
  const [editItem, setEditItem] = useState<any>(null);
  const [editForm, setEditForm] = useState({
    rawi_kitab: '',
    sumber_jenis: 'hadist',
    nama_surat: '',
    no_ayat: '',
    juz: '',
    halaman: '',
    no_hadist: '',
    kelompok_id: '',
  });
  const [savingEdit, setSavingEdit] = useState(false);

  const [bulkKitabTarget, setBulkKitabTarget] = useState('');
  const [bulkKelompokTarget, setBulkKelompokTarget] = useState('');
  const [bulkSaving, setBulkSaving] = useState(false);

  // Load kelompok list sekali
  useEffect(() => {
    fetch('/api/hadist/kelompok')
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.kelompok)) setKelompokOptions(d.kelompok);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchQuery.trim());
      setCurrentPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchQuery]);

  const fetchDetail = async (fresh = false) => {
    try {
      setLoading(true);
      const params = new URLSearchParams();
      params.set('page', String(currentPage));
      params.set('limit', isQuranPage ? '50' : '20');
      if (debouncedSearch) params.set('search', debouncedSearch);
      if (selectedKelompokFilter !== 'all') params.set('kelompok_id', selectedKelompokFilter);
      if (fresh) params.set('fresh', '1');

      if (isQuranPage) {
        params.set('surah_id', String(activeSurahId));
        params.set('mode', quranMode);
      } else if (selectedJuz) {
        params.set('juz', selectedJuz);
      }

      const res = await fetch(
        `/api/hadist/kitab/${encodeURIComponent(slugStr)}?${params.toString()}`
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat detail kitab');

      setRelatedBrosurs(data.related_brosurs || []);
      setTotalPages(data.pagination?.totalPages || 1);
      setTotalFiltered(data.pagination?.total || 0);

      if (isQuranPage) {
        setSurahs(data.surahs || []);
        setActiveSurahInfo(data.activeSurah || null);
        setAyats(data.ayats || []);
        setQuranStats(data.stats || null);
        setUnmappedQuranItems(data.unmapped_items || []);
      } else {
        setKitabMeta(data.kitab || null);
        setHadistItems(data.items || []);
        setAvailableJuz(data.availableJuz || []);
      }
    } catch (e) {
      console.error('Error loading detail kitab:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (slugStr) fetchDetail(false);
  }, [slugStr, currentPage, debouncedSearch, selectedJuz, selectedKelompokFilter, activeSurahId, quranMode]);

  const handleEnsureAllQuranSeeded = async () => {
    try {
      setSeedingQuran(true);
      const res = await fetch('/api/hadist/kitab/al-quran/ensure-seed', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal seed Al-Qur\'an');
      alert(
        `Al-Qur'an lokal lengkap! Total ${data.totalSurah} surah, ${data.totalAyat} ayat (${data.seededInRun} surah baru disinkronkan).`
      );
      fetchDetail(true);
    } catch (e: any) {
      alert('Gagal melengkapi Al-Qur\'an: ' + (e.message || e));
    } finally {
      setSeedingQuran(false);
    }
  };

  const regenerateSingleBrosur = async (brosurId: string, judul?: string) => {
    setRunningDeepSeekIds((prev) => new Set(prev).add(brosurId));
    try {
      const res = await fetch('/api/hadist/generate-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brosur_id: brosurId,
          judul: judul || '',
          auto_save: true,
          replace_existing: true,
          skip_if_unchanged: false,
          status_hadist: 'terverifikasi',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'DeepSeek API gagal');
      return {
        ok: true,
        savedCount: data.savedCount ?? data.items?.length ?? 0,
        unknownCount: Number(data.unknownCount || 0),
      };
    } finally {
      setRunningDeepSeekIds((prev) => {
        const next = new Set(prev);
        next.delete(brosurId);
        return next;
      });
    }
  };

  const triggerFlutterSyncNotif = async (
    kind: HadistSyncChangeKind,
    itemCount: number,
    brosurCount = 0,
    sampleTitle?: string
  ) => {
    if (!notifyFlutterUsers || itemCount <= 0) return;
    const result = await sendHadistSyncPushNotification({
      kind,
      itemCount,
      brosurCount,
      sampleTitle,
      kitabName: kitabMeta?.nama || slugStr,
    });
    setPushNotifBanner(result);
    showSnackbar({
      title:
        result.status === 'sent'
          ? 'Notif Flutter Terkirim'
          : result.status === 'simulated'
            ? 'Notif Flutter (Simulasi)'
            : 'Notif Flutter Gagal',
      message: result.message,
      variant: result.status === 'failed' ? 'warning' : 'success',
    });
  };

  const handleSingleReverseDeepSeek = async (b: RelatedBrosur) => {
    if (
      !window.confirm(
        `Generate ulang brosur "${b.judul}" dengan DeepSeek AI?\n\nSeluruh kutipan dari brosur ini akan diekstrak ulang, diklasifikasikan ke Al-Qur'an / Kitab Hadits, dan otomatis masuk kelompok/tema.`
      )
    ) {
      return;
    }
    try {
      const r = await regenerateSingleBrosur(b.id, b.judul);
      if (slugStr === 'tidak-dikenal' && r.unknownCount > 0) {
        const classified = Math.max(0, r.savedCount - r.unknownCount);
        showSnackbar({
          title: `Re-Generate Selesai (${r.savedCount} Dalil)`,
          message: `• ${classified} masuk ke kitabnya.\n• ${r.unknownCount} tetap Tidak Dikenal (naskah tidak menyebut kitab).`,
          variant: 'info',
        });
      } else {
        showSnackbar({
          title: 'Re-Generate DeepSeek Berhasil!',
          message: `${r.savedCount} dalil tersimpan & diperbarui dari "${b.judul}".`,
          variant: 'success',
        });
      }
      fetchDetail(true);
      await triggerFlutterSyncNotif('adjust', r.savedCount || 1, 1, b.judul);
    } catch (e: any) {
      showSnackbar({
        title: 'Gagal Re-Generate DeepSeek',
        message: e?.message || String(e),
        variant: 'error',
      });
    }
  };

  const handleBatchReverseAllBrosurs = async () => {
    if (relatedBrosurs.length === 0) return;
    if (
      !window.confirm(
        `Reverse & Re-Generate seluruh ${relatedBrosurs.length} brosur terkait kitab ini memakai DeepSeek AI?\n\nData kitab, nomor hadits/ayat, dan kelompok tema akan disesuaikan ulang otomatis.`
      )
    ) {
      return;
    }

    cancelBatchRef.current = false;
    setBatchRegenState({
      running: true,
      current: 0,
      total: relatedBrosurs.length,
      label: 'Memulai antrean DeepSeek...',
      succeeded: 0,
      failed: 0,
    });

    let okCount = 0;
    let errCount = 0;
    let totalSavedDalil = 0;
    for (let i = 0; i < relatedBrosurs.length; i++) {
      if (cancelBatchRef.current) break;
      const b = relatedBrosurs[i];
      setBatchRegenState({
        running: true,
        current: i + 1,
        total: relatedBrosurs.length,
        label: b.judul,
        succeeded: okCount,
        failed: errCount,
      });
      try {
        const res = await regenerateSingleBrosur(b.id, b.judul);
        okCount++;
        totalSavedDalil += res.savedCount || 0;
      } catch {
        errCount++;
      }
    }

    setBatchRegenState({
      running: false,
      current: relatedBrosurs.length,
      total: relatedBrosurs.length,
      label: cancelBatchRef.current ? 'Dibatalkan' : 'Selesai',
      succeeded: okCount,
      failed: errCount,
    });
    fetchDetail(true);
    if (okCount > 0) {
      await triggerFlutterSyncNotif('adjust', totalSavedDalil || okCount, okCount);
    }
  };

  const openQuickEdit = (item: any) => {
    setEditItem(item);
    setEditForm({
      rawi_kitab: item.rawi_kitab || '',
      sumber_jenis: item.sumber_jenis || (isQuranPage ? 'quran' : 'hadist'),
      nama_surat: item.nama_surat || '',
      no_ayat: item.no_ayat || '',
      juz: item.juz || '',
      halaman: item.halaman || '',
      no_hadist: item.no_hadist || '',
      kelompok_id: item.kelompok_id || '',
    });
  };

  const handleSaveQuickEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editItem?.id) return;
    try {
      setSavingEdit(true);
      const isQ = editForm.sumber_jenis === 'quran';
      const res = await fetch('/api/hadist/items', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id: editItem.id,
          sumber_jenis: editForm.sumber_jenis,
          rawi_kitab: isQ ? "Al-Qur'an" : editForm.rawi_kitab || 'Sumber Tidak Dikenal',
          nama_surat: isQ ? editForm.nama_surat : null,
          no_ayat: isQ ? editForm.no_ayat : null,
          juz: isQ ? null : editForm.juz,
          halaman: isQ ? null : editForm.halaman,
          no_hadist: isQ ? editForm.no_hadist : editForm.no_hadist,
          kelompok_id: editForm.kelompok_id || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan');
      setEditItem(null);
      fetchDetail(true);
      await triggerFlutterSyncNotif('adjust', 1);
    } catch (err: any) {
      alert('Gagal menyimpan penyesuaian: ' + (err.message || err));
    } finally {
      setSavingEdit(false);
    }
  };

  const handleBulkAdjust = async () => {
    if (selectedIds.size === 0) return;
    if (!bulkKitabTarget && !bulkKelompokTarget) {
      alert('Pilih Kitab Tujuan atau Kelompok/Tema Tujuan terlebih dahulu.');
      return;
    }
    try {
      setBulkSaving(true);
      const payload: any = { ids: Array.from(selectedIds) };
      if (bulkKitabTarget === "Al-Qur'an") {
        payload.rawi_kitab = "Al-Qur'an";
        payload.sumber_jenis = 'quran';
      } else if (bulkKitabTarget) {
        payload.rawi_kitab = bulkKitabTarget;
        payload.sumber_jenis = 'hadist';
      }
      if (bulkKelompokTarget === '__none__') {
        payload.kelompok_id = null;
      } else if (bulkKelompokTarget) {
        payload.kelompok_id = bulkKelompokTarget;
      }

      const res = await fetch('/api/hadist/items', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Bulk update gagal');
      const adjustedCount = selectedIds.size;
      setSelectedIds(new Set());
      setBulkKitabTarget('');
      setBulkKelompokTarget('');
      fetchDetail(true);
      await triggerFlutterSyncNotif('adjust', adjustedCount);
    } catch (e: any) {
      alert('Gagal memperbarui massal: ' + (e.message || e));
    } finally {
      setBulkSaving(false);
    }
  };

  const handleDeleteItem = async (item: any) => {
    if (!item?.id) return;
    if (!window.confirm('Hapus item dalil ini dari database? Data di perangkat Flutter juga akan ikut tersinkron terhapus saat update.')) {
      return;
    }
    setDeletingIds((prev) => new Set(prev).add(item.id));
    try {
      const res = await fetch(`/api/hadist/items?id=${encodeURIComponent(item.id)}`, {
        method: 'DELETE',
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || 'Gagal menghapus item');
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
      fetchDetail(true);
      await triggerFlutterSyncNotif('delete', 1);
    } catch (e: any) {
      alert('Gagal menghapus item: ' + (e.message || e));
    } finally {
      setDeletingIds((prev) => {
        const next = new Set(prev);
        next.delete(item.id);
        return next;
      });
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    if (!window.confirm(`Hapus ${ids.length} item dalil terpilih secara permanen?\nPerubahan penghapusan akan disinkronkan ke perangkat Flutter.`)) {
      return;
    }
    setBulkSaving(true);
    let deletedCount = 0;
    try {
      for (let i = 0; i < ids.length; i += 8) {
        const chunk = ids.slice(i, i + 8);
        const results = await Promise.all(
          chunk.map((id) =>
            fetch(`/api/hadist/items?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
              .then((r) => r.ok)
              .catch(() => false)
          )
        );
        deletedCount += results.filter(Boolean).length;
      }
      setSelectedIds(new Set());
      fetchDetail(true);
      if (deletedCount > 0) {
        await triggerFlutterSyncNotif('delete', deletedCount);
      }
    } catch (e: any) {
      alert('Gagal menghapus massal: ' + (e.message || e));
    } finally {
      setBulkSaving(false);
    }
  };

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllOnPage = () => {
    const ids = hadistItems.map((h) => h.id).filter(Boolean);
    const allSelected = ids.length > 0 && ids.every((id) => selectedIds.has(id));
    if (allSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(ids));
    }
  };

  const displayKitabTitle = isQuranPage
    ? "Al-Qur'anul Karim"
    : slugStr === 'tidak-dikenal'
      ? 'Sumber Tidak Dikenal'
      : slugStr === 'lainnya'
        ? 'Kitab Lainnya'
        : `HR. ${kitabMeta?.nama || slugStr}`;

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Amiri:wght@400;700&display=swap');
        .font-jakarta { font-family: 'Plus Jakarta Sans', sans-serif; }
        .arabic-text { font-family: 'Amiri', serif; direction: rtl; }
      `,
        }}
      />

      <div className="p-4 sm:p-6 space-y-5 font-jakarta text-slate-800 bg-slate-50/60 min-h-full">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/dashboard/hadist/kitab"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-emerald-700 bg-white px-3.5 py-2 rounded-full border border-slate-200 shadow-2xs transition"
          >
            <ArrowLeft className="w-4 h-4" /> Kembali ke Master Kitab
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {isQuranPage && (
              <button
                type="button"
                onClick={handleEnsureAllQuranSeeded}
                disabled={seedingQuran}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-white border border-emerald-200 text-emerald-700 hover:bg-emerald-50 disabled:opacity-50 transition cursor-pointer"
              >
                {seedingQuran ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Database className="w-3.5 h-3.5" />
                )}
                {seedingQuran ? 'Melengkapi 114 Surah...' : 'Sinkronkan 114 Surah Lengkap'}
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowReverseModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 shadow-xs transition cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Reverse Brosur &amp; Re-Generate DeepSeek ({relatedBrosurs.length})
            </button>

            <label
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-white border border-slate-200 text-slate-700 cursor-pointer"
              title="Kirim push notifikasi ke HP Flutter (topik hadits_update) setiap kali data disesuaikan, ditambah, atau dihapus"
            >
              <input
                type="checkbox"
                checked={notifyFlutterUsers}
                onChange={(e) => setNotifyFlutterUsers(e.target.checked)}
                className="w-3.5 h-3.5 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
              />
              <Bell className="w-3.5 h-3.5 text-sky-600" />
              <span>Notif Unduhan Flutter</span>
            </label>

            <button
              type="button"
              onClick={() => fetchDetail(true)}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        </div>

        {pushNotifBanner && (
          <div className={`rounded-2xl border p-3.5 flex items-center justify-between gap-3 text-xs ${
            pushNotifBanner.status === 'sent'
              ? 'bg-sky-50 border-sky-200 text-sky-900'
              : pushNotifBanner.status === 'simulated'
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}>
            <div className="flex items-center gap-2.5 min-w-0">
              <Bell className="w-4 h-4 shrink-0" />
              <span className="font-semibold">{pushNotifBanner.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setPushNotifBanner(null)}
              className="p-1 rounded-lg hover:bg-black/5 transition cursor-pointer shrink-0"
              title="Tutup info notifikasi"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Hero Header */}
        <div
          className={`p-6 rounded-2xl border shadow-xs relative overflow-hidden ${
            isQuranPage
              ? 'bg-gradient-to-br from-emerald-700 via-emerald-800 to-teal-900 text-white border-emerald-700'
              : 'bg-white border-slate-200/80 text-slate-900'
          }`}
        >
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <div
                className={`flex items-center gap-2 text-xs font-bold mb-1 ${
                  isQuranPage ? 'text-emerald-200' : 'text-emerald-600'
                }`}
              >
                {isQuranPage ? <BookOpenCheck className="w-4 h-4" /> : <Book className="w-4 h-4" />}
                <span>
                  {isQuranPage
                    ? "Mushaf 114 Surah Komplit • Note Brosur Otomatis"
                    : 'Detail Kitab & Reverse Tracking ke Brosur'}
                </span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{displayKitabTitle}</h1>
              <p className={`text-xs sm:text-sm mt-1 ${isQuranPage ? 'text-emerald-100' : 'text-slate-500'}`}>
                {isQuranPage
                  ? 'Disajikan berurutan lengkap sesuai nomor Surah dan Ayat. Ayat yang dikutip dalam Brosur Ahad Pagi ditandai otomatis beserta catatan brosur dan temanya.'
                  : `${kitabMeta?.title || 'Koleksi Hadits'} — Terurut ketat Juz → Halaman → Nomor Hadits, dilengkapi alat audit & Reverse DeepSeek ke brosur sumber.`}
              </p>
            </div>

            {isQuranPage && quranStats && (
              <div className="grid grid-cols-3 gap-2.5 shrink-0 text-center">
                <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-xl px-3.5 py-2.5">
                  <div className="text-lg font-black">{quranStats.totalSurah}</div>
                  <div className="text-[10px] text-emerald-100 uppercase font-bold">Surah</div>
                </div>
                <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-xl px-3.5 py-2.5">
                  <div className="text-lg font-black">{quranStats.totalQuranCitations}</div>
                  <div className="text-[10px] text-emerald-100 uppercase font-bold">Rujukan Brosur</div>
                </div>
                <div className="bg-white/10 backdrop-blur-xs border border-white/15 rounded-xl px-3.5 py-2.5">
                  <div className="text-lg font-black">{quranStats.unmappedCount}</div>
                  <div className="text-[10px] text-emerald-100 uppercase font-bold">Perlu Cek</div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ============================================================ */}
        {/* MODE 1: DETAIL AL-QUR'AN KOMPLIT URUT SURAH & AYAT + BROSUR  */}
        {/* ============================================================ */}
        {isQuranPage ? (
          <div className="space-y-4">
            {/* Toolbar Pemilihan Surah & Filter */}
            <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  value={activeSurahId}
                  onChange={(e) => {
                    setActiveSurahId(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  className="text-xs font-bold bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                >
                  {surahs.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id}. {s.nama_latin} ({s.jumlah_ayat} ayat)
                      {s.brosur_ref_count > 0 ? ` — [${s.brosur_ref_count} Note Brosur]` : ''}
                    </option>
                  ))}
                </select>

                <div className="inline-flex rounded-xl border border-slate-200 p-0.5 bg-slate-50">
                  <button
                    type="button"
                    onClick={() => {
                      setQuranMode('complete');
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      quranMode === 'complete'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Semua Ayat Komplit
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setQuranMode('brosur_only');
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                      quranMode === 'brosur_only'
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Ada Note Brosur ({quranStats?.activeSurahCitations ?? 0})
                  </button>
                </div>

                <select
                  value={selectedKelompokFilter}
                  onChange={(e) => {
                    setSelectedKelompokFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="text-xs font-semibold bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-slate-700 cursor-pointer"
                >
                  <option value="all">Semua Kelompok</option>
                  <option value="none">Tanpa Kelompok</option>
                  {kelompokOptions.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama_kelompok}
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative w-full lg:w-72">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Cari nomor ayat, terjemah, brosur..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>
            </div>

            {/* Banner info surah aktif + nav prev/next surah */}
            {activeSurahInfo && (
              <div className="bg-white px-5 py-3.5 rounded-2xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-sm font-extrabold text-slate-900">
                    QS. {activeSurahInfo.id}. {activeSurahInfo.nama_latin}{' '}
                    <span className="arabic-text text-emerald-700 mr-1">({activeSurahInfo.nama_arab})</span>
                  </span>
                  <span className="text-xs text-slate-500 ml-2">
                    {activeSurahInfo.arti} • {activeSurahInfo.jumlah_ayat} Ayat • {activeSurahInfo.tempat_turun}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={activeSurahId <= 1}
                    onClick={() => {
                      setActiveSurahId((s) => Math.max(1, s - 1));
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    ← Surah Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={activeSurahId >= 114}
                    onClick={() => {
                      setActiveSurahId((s) => Math.min(114, s + 1));
                      setCurrentPage(1);
                    }}
                    className="px-2.5 py-1.5 text-xs font-bold rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 disabled:opacity-40 cursor-pointer"
                  >
                    Surah Berikutnya →
                  </button>
                </div>
              </div>
            )}

            {/* Daftar Ayat Berurutan + Note Brosur */}
            <div className="space-y-3">
              {loading ? (
                <div className="bg-white rounded-2xl border border-slate-200 py-16 text-center text-slate-400">
                  <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2 text-emerald-600" />
                  <p className="text-xs font-semibold">Memuat ayat lengkap Al-Qur&apos;an...</p>
                </div>
              ) : ayats.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 py-14 text-center text-slate-400 text-xs">
                  {quranMode === 'brosur_only'
                    ? 'Belum ada ayat pada surah ini yang tertaut ke brosur. Coba pilih surah lain bertanda [Note Brosur] atau jalankan Reverse DeepSeek.'
                    : 'Tidak ada ayat yang cocok dengan filter.'}
                </div>
              ) : (
                ayats.map((ayat) => {
                  const hasBrosur = Array.isArray(ayat.brosur_notes) && ayat.brosur_notes.length > 0;
                  return (
                    <div
                      key={`${ayat.surah_id}:${ayat.nomor_ayat}`}
                      className={`rounded-2xl border p-5 transition ${
                        hasBrosur
                          ? 'bg-emerald-50/45 border-emerald-300 shadow-xs'
                          : 'bg-white border-slate-200/80'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`px-2.5 py-1 rounded-lg text-xs font-extrabold border ${
                              hasBrosur
                                ? 'bg-emerald-600 text-white border-emerald-700'
                                : 'bg-slate-100 text-slate-700 border-slate-200'
                            }`}
                          >
                            QS. {ayat.surah_id}:{ayat.nomor_ayat}
                          </span>
                          {hasBrosur && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                              <FileText className="w-3 h-3" />
                              Dirujuk di {ayat.brosur_notes.length} Brosur
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="arabic-text text-2xl text-slate-900 font-semibold leading-[2.3] text-right mb-3">
                        {ayat.teks_arab}
                      </p>
                      {ayat.teks_latin && (
                        <p className="text-[11px] text-emerald-700/90 italic mb-1.5">{ayat.teks_latin}</p>
                      )}
                      <p className="text-xs sm:text-[13px] text-slate-700 leading-relaxed">
                        {ayat.teks_indonesia}
                      </p>

                      {/* Note Brosur bila ayat sesuai dengan brosur */}
                      {hasBrosur && (
                        <div className="mt-4 pt-3 border-t border-emerald-200/80 space-y-2">
                          <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800">
                            Note Brosur Terkait Ayat Ini:
                          </div>
                          {ayat.brosur_notes.map((note: any) => (
                            <div
                              key={note.id}
                              className="bg-white rounded-xl border border-emerald-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                            >
                              <div className="space-y-1 flex-1">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  {note.brosur ? (
                                    <Link
                                      href={`/bap/${note.brosur.tahun || 2026}/${encodeURIComponent(
                                        note.brosur.slug || note.brosur_id
                                      )}`}
                                      className="text-xs font-bold text-emerald-700 hover:underline inline-flex items-center gap-1"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      {note.brosur.judul} ({note.brosur.tahun || '-'})
                                    </Link>
                                  ) : (
                                    <span className="text-xs font-bold text-slate-700">
                                      Brosur ID: {note.brosur_id}
                                    </span>
                                  )}
                                  {note.kelompok_hadist?.nama_kelompok && (
                                    <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                      {note.kelompok_hadist.nama_kelompok}
                                    </span>
                                  )}
                                </div>
                                {note.catatan && (
                                  <p className="text-[11px] text-slate-600">{note.catatan}</p>
                                )}
                              </div>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => openQuickEdit(note)}
                                  className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-50 border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer inline-flex items-center gap-1"
                                >
                                  <Edit3 className="w-3 h-3" /> Sesuaikan
                                </button>
                                {note.brosur_id && (
                                  <button
                                    type="button"
                                    disabled={runningDeepSeekIds.has(note.brosur_id)}
                                    onClick={() =>
                                      handleSingleReverseDeepSeek({
                                        id: note.brosur_id,
                                        judul: note.brosur?.judul || note.brosur_id,
                                        tahun: note.brosur?.tahun || null,
                                        slug: note.brosur?.slug || null,
                                        item_count: 1,
                                      })
                                    }
                                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer inline-flex items-center gap-1"
                                  >
                                    {runningDeepSeekIds.has(note.brosur_id) ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <Sparkles className="w-3 h-3" />
                                    )}
                                    DeepSeek
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {/* Rujukan Qur'an yang belum terpetakan ke Surah */}
            {unmappedQuranItems.length > 0 && (
              <div className="bg-amber-50/70 border border-amber-200 rounded-2xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-extrabold text-amber-900">
                    Kutipan Al-Qur&apos;an yang Belum Terikat Nomor Surah/Ayat ({unmappedQuranItems.length})
                  </h3>
                  <button
                    type="button"
                    onClick={() => setShowReverseModal(true)}
                    className="text-[11px] font-bold text-indigo-700 hover:underline cursor-pointer"
                  >
                    Re-Generate Brosurnya dengan DeepSeek →
                  </button>
                </div>
                <div className="space-y-2">
                  {unmappedQuranItems.slice(0, 10).map((it) => (
                    <div
                      key={it.id}
                      className="bg-white p-3 rounded-xl border border-amber-200 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="font-bold text-slate-800 truncate">
                          {it.perawi_sumber || it.rawi_kitab || 'Kutipan Al-Qur\'an'} —{' '}
                          <span className="text-emerald-700">{it.brosur?.judul || it.brosur_id}</span>
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">{it.terjemahan}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => openQuickEdit(it)}
                        className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-amber-100 text-amber-900 hover:bg-amber-200 cursor-pointer shrink-0"
                      >
                        Sesuaikan Surat &amp; Ayat
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          /* ============================================================ */
          /* MODE 2: DETAIL KITAB HADITS & SUMBER TIDAK DIKENAL           */
          /* ============================================================ */
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
            {/* Toolbar */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-slate-50/50">
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative w-64">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Cari matan, juz, hal, no, brosur..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-xl text-xs font-medium focus:outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>

                {availableJuz.length > 0 && (
                  <select
                    value={selectedJuz}
                    onChange={(e) => {
                      setSelectedJuz(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="text-xs font-semibold bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-slate-700 cursor-pointer"
                  >
                    <option value="">Semua Juz</option>
                    {availableJuz.map((j) => (
                      <option key={j} value={String(j)}>
                        Juz {j}
                      </option>
                    ))}
                  </select>
                )}

                <select
                  value={selectedKelompokFilter}
                  onChange={(e) => {
                    setSelectedKelompokFilter(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="text-xs font-semibold bg-white border border-slate-200 rounded-xl px-2.5 py-2 text-slate-700 cursor-pointer"
                >
                  <option value="all">Semua Kelompok</option>
                  <option value="none">Tanpa Kelompok</option>
                  {kelompokOptions.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nama_kelompok}
                    </option>
                  ))}
                </select>
              </div>

              <div className="text-xs font-semibold text-slate-500">
                Total <b className="text-slate-900">{totalFiltered}</b> entri •{' '}
                <b className="text-indigo-700">{relatedBrosurs.length}</b> brosur sumber
              </div>
            </div>

            {/* Bulk Adjust Bar bila ada item dicentang */}
            {selectedIds.size > 0 && (
              <div className="px-5 py-3 bg-indigo-50 border-b border-indigo-200 flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs font-bold text-indigo-900">
                  {selectedIds.size} item dipilih untuk disesuaikan massal:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={bulkKitabTarget}
                    onChange={(e) => setBulkKitabTarget(e.target.value)}
                    className="text-xs font-semibold bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 text-slate-700"
                  >
                    <option value="">-- Ubah Kitab (Opsional) --</option>
                    {KITAB_CATALOG.map((k) => (
                      <option key={k.id} value={k.nama}>
                        {k.nama}
                      </option>
                    ))}
                    <option value="Sumber Tidak Dikenal">Sumber Tidak Dikenal</option>
                  </select>

                  <select
                    value={bulkKelompokTarget}
                    onChange={(e) => setBulkKelompokTarget(e.target.value)}
                    className="text-xs font-semibold bg-white border border-indigo-200 rounded-lg px-2.5 py-1.5 text-slate-700"
                  >
                    <option value="">-- Ubah Kelompok (Opsional) --</option>
                    <option value="__none__">Lepas Kelompok (Null)</option>
                    {kelompokOptions.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama_kelompok}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={handleBulkAdjust}
                    disabled={bulkSaving}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    {bulkSaving ? 'Menyimpan...' : 'Terapkan'}
                  </button>

                  <button
                    type="button"
                    onClick={handleBulkDelete}
                    disabled={bulkSaving}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                    title="Hapus semua item terpilih"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Hapus ({selectedIds.size})
                  </button>
                </div>
              </div>
            )}

            {/* Table */}
            <div className="overflow-x-auto min-h-[360px]">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50/80 text-slate-500 font-semibold border-b border-slate-200/70 uppercase tracking-wider">
                    <th className="py-3.5 px-3 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          hadistItems.length > 0 && hadistItems.every((h) => selectedIds.has(h.id))
                        }
                        onChange={toggleSelectAllOnPage}
                        className="cursor-pointer"
                      />
                    </th>
                    <th className="py-3.5 px-4 w-36">Juz / Hal / No</th>
                    <th className="py-3.5 px-5">Teks Arab, Terjemah &amp; Brosur Asal</th>
                    <th className="py-3.5 px-4 w-48">Perawi / Kelompok</th>
                    <th className="py-3.5 px-4 w-28 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-slate-600">
                  {loading ? (
                    <tr>
                      <td colSpan={5} className="py-16 text-center">
                        <Loader2 className="w-7 h-7 animate-spin mx-auto mb-2 text-emerald-600" />
                        <span className="font-semibold text-xs text-slate-400">
                          Memuat hadits berurutan...
                        </span>
                      </td>
                    </tr>
                  ) : hadistItems.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-16 text-center text-slate-400">
                        <Filter className="w-8 h-8 mx-auto mb-2 text-slate-200" />
                        Tidak ada data ditemukan pada filter ini.
                      </td>
                    </tr>
                  ) : (
                    hadistItems.map((hadist) => {
                      const t = hadist._takhrij || { juz: null, hal: null, no: null };
                      return (
                        <tr key={hadist.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-4 px-3 align-top text-center">
                            <input
                              type="checkbox"
                              checked={selectedIds.has(hadist.id)}
                              onChange={() => toggleSelectRow(hadist.id)}
                              className="cursor-pointer mt-1"
                            />
                          </td>
                          <td className="py-4 px-4 align-top">
                            <div className="flex flex-col gap-1 items-start">
                              {t.juz !== null && (
                                <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                                  Juz {t.juz}
                                </span>
                              )}
                              {t.hal !== null && (
                                <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 font-semibold text-[11px]">
                                  Hal. {t.hal}
                                </span>
                              )}
                              {t.no !== null && (
                                <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 font-semibold text-[11px]">
                                  No. {t.no}
                                </span>
                              )}
                              {t.juz === null && t.hal === null && t.no === null && (
                                <span className="text-[11px] text-slate-400 italic">Tanpa nomor</span>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-5 max-w-xs sm:max-w-lg align-top">
                            <p className="arabic-text text-slate-800 text-[18px] font-semibold mb-2 leading-[2.2] text-right">
                              {hadist.kutipan_arab || 'Tanpa Teks Arab'}
                            </p>
                            <p className="text-slate-600 text-[12px] leading-relaxed italic border-l-2 border-slate-200 pl-3">
                              &ldquo;{hadist.terjemahan || 'Tanpa Terjemahan'}&rdquo;
                            </p>
                            {hadist.brosur && (
                              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                                <Link
                                  href={`/bap/${hadist.brosur.tahun || 2026}/${encodeURIComponent(
                                    hadist.brosur.slug || hadist.brosur_id
                                  )}`}
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 hover:underline"
                                >
                                  <FileText className="w-3 h-3" />
                                  {hadist.brosur.judul} ({hadist.brosur.tahun || '-'})
                                </Link>
                                <button
                                  type="button"
                                  disabled={runningDeepSeekIds.has(hadist.brosur_id)}
                                  onClick={() =>
                                    handleSingleReverseDeepSeek({
                                      id: hadist.brosur_id,
                                      judul: hadist.brosur.judul,
                                      tahun: hadist.brosur.tahun,
                                      slug: hadist.brosur.slug,
                                      item_count: 1,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                                >
                                  {runningDeepSeekIds.has(hadist.brosur_id) ? (
                                    <Loader2 className="w-2.5 h-2.5 animate-spin" />
                                  ) : (
                                    <Sparkles className="w-2.5 h-2.5" />
                                  )}
                                  Re-Generate DeepSeek
                                </button>
                              </div>
                            )}
                          </td>
                          <td className="py-4 px-4 align-top">
                            <div className="flex flex-col gap-1.5 items-start">
                              {hadist.rawi_teratas && (
                                <span className="px-2 py-0.5 rounded-full font-semibold text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200/60">
                                  {hadist.rawi_teratas}
                                </span>
                              )}
                              {hadist.kelompok_hadist?.nama_kelompok ? (
                                <span className="px-2 py-0.5 rounded-full font-medium text-[11px] bg-blue-50 text-blue-700 border border-blue-200/60">
                                  {hadist.kelompok_hadist.nama_kelompok}
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full font-medium text-[10px] bg-amber-50 text-amber-700 border border-amber-200/60">
                                  Tanpa Kelompok
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-4 px-4 text-right align-top">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                type="button"
                                onClick={() => openQuickEdit(hadist)}
                                className="p-1.5 text-slate-400 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition cursor-pointer"
                                title="Sesuaikan Kitab / Kelompok"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={deletingIds.has(hadist.id)}
                                onClick={() => handleDeleteItem(hadist)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition disabled:opacity-40 cursor-pointer"
                                title="Hapus Dalil"
                              >
                                {deletingIds.has(hadist.id) ? (
                                  <Loader2 className="w-4 h-4 animate-spin text-rose-600" />
                                ) : (
                                  <Trash2 className="w-4 h-4" />
                                )}
                              </button>
                              <Link
                                href={`/dashboard/hadist/kitab/${encodeURIComponent(slugStr)}/${hadist.id}`}
                                className="p-1.5 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50 rounded-lg transition"
                                title="Lihat Detail"
                              >
                                <Eye className="w-4 h-4" />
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
          </div>
        )}

        {/* Footer Pagination (Server-Side) */}
        <div className="bg-white px-5 py-3.5 rounded-2xl border border-slate-200/80 flex items-center justify-between text-xs text-slate-500">
          <span>
            Halaman <strong className="text-slate-900">{currentPage}</strong> dari{' '}
            <strong className="text-slate-900">{totalPages}</strong> • Total{' '}
            <strong className="text-slate-900">{totalFiltered}</strong> entri
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold flex items-center gap-1 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold flex items-center gap-1 cursor-pointer"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* ========================================================= */}
      {/* MODAL REVERSE BROSUR → RE-GENERATE DENGAN DEEPSEEK         */}
      {/* ========================================================= */}
      {showReverseModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 font-jakarta">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-3xl max-h-[88vh] flex flex-col overflow-hidden">
            <div className="p-5 border-b border-slate-100 bg-slate-50/70 flex items-start justify-between gap-4">
              <div>
                <h2 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-indigo-600" />
                  Reverse Brosur Terkait ({displayKitabTitle})
                </h2>
                <p className="text-xs text-slate-500 mt-1">
                  Lacak balik brosur sumber lalu generate ulang dengan DeepSeek agar nama kitab, ayat Al-Qur&apos;an, juz/hal/no, dan kelompok tema otomatis tersesuaikan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowReverseModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {batchRegenState.running && (
              <div className="px-5 py-3 bg-indigo-50 border-b border-indigo-200 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-indigo-900">
                    DeepSeek AI: {batchRegenState.current}/{batchRegenState.total} ({batchRegenState.succeeded} berhasil, {batchRegenState.failed} gagal)
                  </div>
                  <div className="text-[11px] text-indigo-700 truncate">{batchRegenState.label}</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    cancelBatchRef.current = true;
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Square className="w-3 h-3" /> Hentikan
                </button>
              </div>
            )}

            <div className="p-5 overflow-y-auto flex-1 space-y-2.5">
              {relatedBrosurs.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-400">
                  Belum ada brosur sumber terkait untuk kategori ini.
                </div>
              ) : (
                relatedBrosurs.map((b) => (
                  <div
                    key={b.id}
                    className="p-3.5 rounded-xl border border-slate-200/80 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/bap/${b.tahun || 2026}/${encodeURIComponent(b.slug || b.id)}`}
                        className="text-xs font-bold text-slate-900 hover:text-emerald-700 hover:underline block truncate"
                      >
                        {b.judul}
                      </Link>
                      <span className="text-[11px] text-slate-500">
                        Tahun {b.tahun || '-'} • <b>{b.item_count}</b> entri pada kategori ini
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={runningDeepSeekIds.has(b.id) || batchRegenState.running}
                      onClick={() => handleSingleReverseDeepSeek(b)}
                      className="px-3 py-1.5 rounded-lg text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                      {runningDeepSeekIds.has(b.id) ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      {runningDeepSeekIds.has(b.id) ? 'Memproses...' : 'Re-Generate DeepSeek'}
                    </button>
                  </div>
                ))
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-between gap-2">
              <button
                type="button"
                disabled={batchRegenState.running || relatedBrosurs.length === 0}
                onClick={handleBatchReverseAllBrosurs}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Re-Generate Semua Brosur ({relatedBrosurs.length})
              </button>
              <button
                type="button"
                onClick={() => setShowReverseModal(false)}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================= */}
      {/* MODAL SESUAIKAN KITAB / AL-QUR'AN / KELOMPOK TEMA         */}
      {/* ========================================================= */}
      {editItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 font-jakarta">
          <form
            onSubmit={handleSaveQuickEdit}
            className="bg-white rounded-2xl border border-slate-200 shadow-xl w-full max-w-lg overflow-hidden"
          >
            <div className="p-4 border-b border-slate-100 bg-slate-50 flex items-center justify-between">
              <h2 className="text-sm font-extrabold text-slate-900">
                Sesuaikan Kategori Kitab &amp; Kelompok
              </h2>
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Jenis Sumber</label>
                  <select
                    value={editForm.sumber_jenis}
                    onChange={(e) => setEditForm({ ...editForm, sumber_jenis: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="hadist">Hadits (HR)</option>
                    <option value="quran">Al-Qur&apos;an (QS)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Kelompok / Tema</label>
                  <select
                    value={editForm.kelompok_id}
                    onChange={(e) => setEditForm({ ...editForm, kelompok_id: e.target.value })}
                    className="w-full px-2.5 py-2 border border-slate-200 rounded-lg bg-white"
                  >
                    <option value="">-- Tanpa Kelompok --</option>
                    {kelompokOptions.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama_kelompok}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {editForm.sumber_jenis === 'quran' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Nama Surat</label>
                    <input
                      type="text"
                      value={editForm.nama_surat}
                      onChange={(e) => setEditForm({ ...editForm, nama_surat: e.target.value })}
                      placeholder="Contoh: Al-Baqarah"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Nomor Ayat</label>
                    <input
                      type="text"
                      value={editForm.no_ayat}
                      onChange={(e) => setEditForm({ ...editForm, no_ayat: e.target.value })}
                      placeholder="Contoh: 183 atau 183-185"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Kitab / Perawi</label>
                    <input
                      type="text"
                      value={editForm.rawi_kitab}
                      onChange={(e) => setEditForm({ ...editForm, rawi_kitab: e.target.value })}
                      placeholder="Contoh: Bukhari, Muslim, Sumber Tidak Dikenal"
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-2.5">
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Juz</label>
                      <input
                        type="text"
                        value={editForm.juz}
                        onChange={(e) => setEditForm({ ...editForm, juz: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Halaman</label>
                      <input
                        type="text"
                        value={editForm.halaman}
                        onChange={(e) => setEditForm({ ...editForm, halaman: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="font-bold text-slate-700 block mb-1">No. Hadits</label>
                      <input
                        type="text"
                        value={editForm.no_hadist}
                        onChange={(e) => setEditForm({ ...editForm, no_hadist: e.target.value })}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditItem(null)}
                className="px-3.5 py-2 rounded-lg text-xs font-bold bg-white border border-slate-200 text-slate-600 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingEdit ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" />
                )}
                Simpan Penyesuaian
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
