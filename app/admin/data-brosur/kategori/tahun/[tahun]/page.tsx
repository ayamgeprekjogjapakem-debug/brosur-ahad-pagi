'use client';

import React, { use, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Edit2,
  Eye,
  FileText,
  Filter,
  Loader2,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

interface BrosurSummary {
  id: string;
  judul: string | null;
  tahun: string | null;
  slug: string | null;
  created_at: string | null;
  updated_at: string | null;
  dalilCount: number;
  mentahCount: number;
}

interface BrosurContent {
  id: string;
  judul: string | null;
  tahun: string | null;
  slug: string | null;
  konten: string | null;
  teks_bersih: string | null;
}

interface ParsedDalil {
  id: string;
  sumber_jenis: string | null;
  nama_surat: string | null;
  no_ayat: string | null;
  kutipan_arab: string | null;
  terjemahan: string | null;
  rawi_kitab: string | null;
  juz: string | null;
  halaman: string | null;
  no_hadist: string | null;
  rawi_teratas: string | null;
  perawi_sumber: string | null;
  catatan: string | null;
  status_hadist: string | null;
}

function stripCommentsAndStyle(html: string): string {
  return (html || '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<script[\s\S]*?<\/script>/gi, '');
}

function toCleanPlainText(raw: string): string {
  return stripCommentsAndStyle(raw)
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6]|\/blockquote)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatTimeShort(createdAt?: string | null, updatedAt?: string | null) {
  const cTime = createdAt ? new Date(createdAt).getTime() : 0;
  const uTime = updatedAt ? new Date(updatedAt).getTime() : 0;
  const isEdited = uTime > 0 && cTime > 0 && Math.abs(uTime - cTime) > 60_000;
  const target = isEdited ? updatedAt : createdAt || updatedAt;
  if (!target) return null;
  const d = new Date(target);
  if (isNaN(d.getTime())) return null;
  return {
    badge: isEdited ? 'Diedit' : 'Upload',
    isEdited,
    date: d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' }),
    time: d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', hour12: false }),
  };
}

export default function KategoriTahunDetailPage({
  params,
}: {
  params: Promise<{ tahun: string }>;
}) {
  const { tahun: rawTahun } = use(params);
  const tahunParam = decodeURIComponent(rawTahun || '').trim();
  const isNumericYear = /^\d{4}$/.test(tahunParam);

  const supabase = useMemo(() => createClient(), []);

  const [allBrosurs, setAllBrosurs] = useState<BrosurSummary[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'parsed' | 'unparsed' | 'mentah'>('all');
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);

  const [selectedBrosurId, setSelectedBrosurId] = useState<string | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [selectedContent, setSelectedContent] = useState<BrosurContent | null>(null);
  const [parsedDalils, setParsedDalils] = useState<ParsedDalil[]>([]);
  const [leftViewMode, setLeftViewMode] = useState<'plain' | 'html'>('plain');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
  const [verifyingAll, setVerifyingAll] = useState(false);

  const fetchYearBrosurs = useCallback(async () => {
    try {
      setLoadingList(true);
      const { data: brosurRows, error } = await supabase
        .from('brosur')
        .select('id, judul, tahun, slug, created_at, updated_at')
        .eq('tahun', tahunParam)
        .order('id', { ascending: true });

      if (error) throw error;
      const rows = (brosurRows || []) as any[];
      const ids = rows.map((r) => r.id).filter(Boolean);

      const countMap: Record<string, { total: number; mentah: number }> = {};
      for (let i = 0; i < ids.length; i += 100) {
        const chunk = ids.slice(i, i + 100);
        const { data: hRows } = await supabase
          .from('hadist_brosur')
          .select('brosur_id, status_hadist')
          .in('brosur_id', chunk);
        for (const h of (hRows || []) as any[]) {
          if (!h.brosur_id) continue;
          if (!countMap[h.brosur_id]) countMap[h.brosur_id] = { total: 0, mentah: 0 };
          countMap[h.brosur_id].total++;
          if (h.status_hadist === 'mentah') countMap[h.brosur_id].mentah++;
        }
      }

      const enriched: BrosurSummary[] = rows.map((r) => ({
        id: r.id,
        judul: r.judul,
        tahun: r.tahun,
        slug: r.slug,
        created_at: r.created_at,
        updated_at: r.updated_at,
        dalilCount: countMap[r.id]?.total || 0,
        mentahCount: countMap[r.id]?.mentah || 0,
      }));

      setAllBrosurs(enriched);
      if (enriched.length > 0 && !selectedBrosurId) {
        setSelectedBrosurId(enriched[0].id);
      }
    } catch (err) {
      console.error('Gagal memuat brosur tahun:', err);
    } finally {
      setLoadingList(false);
    }
  }, [supabase, tahunParam, selectedBrosurId]);

  useEffect(() => {
    fetchYearBrosurs();
  }, [fetchYearBrosurs]);

  const fetchSplitViewDetail = useCallback(
    async (brosurId: string) => {
      try {
        setDetailLoading(true);
        const [{ data: bData }, { data: hData }] = await Promise.all([
          supabase
            .from('brosur')
            .select('id, judul, tahun, slug, konten, teks_bersih')
            .eq('id', brosurId)
            .maybeSingle(),
          supabase
            .from('hadist_brosur')
            .select(
              'id, sumber_jenis, nama_surat, no_ayat, kutipan_arab, terjemahan, rawi_kitab, juz, halaman, no_hadist, rawi_teratas, perawi_sumber, catatan, status_hadist'
            )
            .eq('brosur_id', brosurId)
            .order('created_at', { ascending: true }),
        ]);

        setSelectedContent((bData as BrosurContent) || null);
        setParsedDalils((hData as ParsedDalil[]) || []);
      } catch (err) {
        console.error('Gagal memuat detail perbandingan brosur:', err);
      } finally {
        setDetailLoading(false);
      }
    },
    [supabase]
  );

  useEffect(() => {
    if (selectedBrosurId) {
      fetchSplitViewDetail(selectedBrosurId);
    }
  }, [selectedBrosurId, fetchSplitViewDetail]);

  const filteredBrosurs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allBrosurs.filter((b) => {
      if (statusFilter === 'parsed' && b.dalilCount === 0) return false;
      if (statusFilter === 'unparsed' && b.dalilCount > 0) return false;
      if (statusFilter === 'mentah' && b.mentahCount === 0) return false;
      if (!q) return true;
      return (
        (b.judul || '').toLowerCase().includes(q) ||
        (b.id || '').toLowerCase().includes(q) ||
        (b.slug || '').toLowerCase().includes(q)
      );
    });
  }, [allBrosurs, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredBrosurs.length / limit));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * limit;
  const paginatedBrosurs = filteredBrosurs.slice(startIdx, startIdx + limit);

  useEffect(() => {
    setPage(1);
  }, [search, statusFilter, limit]);

  // Pastikan jika brosur terpilih tidak ada di halaman aktif, tetap valid atau pilih baris pertama saat filter berubah
  useEffect(() => {
    if (paginatedBrosurs.length > 0 && !paginatedBrosurs.some((b) => b.id === selectedBrosurId)) {
      setSelectedBrosurId(paginatedBrosurs[0].id);
    }
  }, [paginatedBrosurs, selectedBrosurId]);

  const totalParsed = allBrosurs.filter((b) => b.dalilCount > 0).length;
  const totalUnparsed = allBrosurs.length - totalParsed;
  const totalDalil = allBrosurs.reduce((s, b) => s + b.dalilCount, 0);
  const totalMentah = allBrosurs.reduce((s, b) => s + b.mentahCount, 0);

  const handleVerifyOne = async (dalilId: string) => {
    try {
      setVerifyingId(dalilId);
      const { error } = await supabase
        .from('hadist_brosur')
        .update({ status_hadist: 'terverifikasi' })
        .eq('id', dalilId);
      if (!error) {
        setParsedDalils((prev) =>
          prev.map((d) => (d.id === dalilId ? { ...d, status_hadist: 'terverifikasi' } : d))
        );
        if (selectedBrosurId) {
          setAllBrosurs((prev) =>
            prev.map((b) =>
              b.id === selectedBrosurId
                ? { ...b, mentahCount: Math.max(0, b.mentahCount - 1) }
                : b
            )
          );
        }
      }
    } finally {
      setVerifyingId(null);
    }
  };

  const handleVerifyAllInBrosur = async () => {
    if (!selectedBrosurId) return;
    try {
      setVerifyingAll(true);
      const { error } = await supabase
        .from('hadist_brosur')
        .update({ status_hadist: 'terverifikasi' })
        .eq('brosur_id', selectedBrosurId)
        .eq('status_hadist', 'mentah');
      if (!error) {
        setParsedDalils((prev) => prev.map((d) => ({ ...d, status_hadist: 'terverifikasi' })));
        setAllBrosurs((prev) =>
          prev.map((b) => (b.id === selectedBrosurId ? { ...b, mentahCount: 0 } : b))
        );
      }
    } finally {
      setVerifyingAll(false);
    }
  };

  const mentahInSelected = parsedDalils.filter((d) => d.status_hadist === 'mentah').length;

  return (
    <div className="max-w-7xl mx-auto space-y-6 pb-16 font-sans text-slate-800">
      {/* Header */}
      <div className="bg-white p-5 sm:p-6 rounded-2xl border border-slate-200/80 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/admin/data-brosur/kategori/tahun"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-emerald-700 transition"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Kategori / Tahun</span>
          </Link>

          <button
            type="button"
            onClick={fetchYearBrosurs}
            disabled={loadingList}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingList ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-emerald-700 text-xs font-bold">
              <Calendar className="w-4 h-4" />
              <span>Detail Kategori / Tahun &amp; Perbandingan Parsing</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
              {isNumericYear ? `Tahun ${tahunParam}` : tahunParam}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500">
              Pilih baris brosur pada tabel di bawah untuk membandingkan naskah asli (kiri) dengan hasil parsing per-hadist (kanan).
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0">
            <div className="px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
              <span className="block text-[10px] font-bold uppercase text-slate-400">Total Brosur</span>
              <span className="text-lg font-extrabold text-slate-900">{allBrosurs.length}</span>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
              <span className="block text-[10px] font-bold uppercase text-emerald-700">Sudah Parsing</span>
              <span className="text-lg font-extrabold text-emerald-800">{totalParsed}</span>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-amber-50/70 border border-amber-200/70">
              <span className="block text-[10px] font-bold uppercase text-amber-700">Belum / Mentah</span>
              <span className="text-lg font-extrabold text-amber-800">
                {totalUnparsed} <span className="text-xs font-semibold">/ {totalMentah} dalil</span>
              </span>
            </div>
            <div className="px-3.5 py-2.5 rounded-xl bg-blue-50/70 border border-blue-200/70">
              <span className="block text-[10px] font-bold uppercase text-blue-700">Total Dalil</span>
              <span className="text-lg font-extrabold text-blue-800">
                {totalDalil.toLocaleString('id-ID')}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Search Toolbar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul atau ID brosur..."
            className="w-full pl-10 pr-4 py-2 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-xl outline-none focus:bg-white focus:border-emerald-500 transition"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <Filter className="w-3.5 h-3.5 text-slate-500" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
              aria-label="Filter status parsing"
            >
              <option value="all">Semua ({allBrosurs.length})</option>
              <option value="parsed">Sudah Parsing ({totalParsed})</option>
              <option value="unparsed">Belum Parsing ({totalUnparsed})</option>
              <option value="mentah">Ada Dalil Mentah</option>
            </select>
          </div>

          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            <span className="text-[11px] text-slate-500 font-medium">Baris:</span>
            <select
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
              className="bg-transparent text-xs font-semibold text-slate-700 outline-none cursor-pointer"
              aria-label="Jumlah baris per halaman"
            >
              <option value={10}>10</option>
              <option value={20}>20</option>
              <option value={50}>50</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tabular Daftar Brosur + Pagination */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                <th className="py-3 pl-4 pr-2 w-12 text-center">#</th>
                <th className="py-3 px-3">Judul Brosur</th>
                <th className="py-3 px-3 w-36 text-center">Status Parsing</th>
                <th className="py-3 px-3 w-28 text-center">Dalil</th>
                <th className="py-3 px-3 w-36 hidden md:table-cell">Waktu</th>
                <th className="py-3 pl-3 pr-4 w-48 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loadingList ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                    Memuat daftar brosur tahun {tahunParam}...
                  </td>
                </tr>
              ) : paginatedBrosurs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    Tidak ada brosur yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                paginatedBrosurs.map((b, idx) => {
                  const isSelected = b.id === selectedBrosurId;
                  const timeInfo = formatTimeShort(b.created_at, b.updated_at);
                  return (
                    <tr
                      key={b.id}
                      onClick={() => setSelectedBrosurId(b.id)}
                      className={`cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/70 ring-1 ring-inset ring-emerald-200'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="py-3 pl-4 pr-2 text-center font-mono text-slate-400">
                        {startIdx + idx + 1}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold text-slate-900 line-clamp-1">
                          {b.judul || b.id}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 mt-0.5">
                          ID: {b.id}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        {b.dalilCount > 0 ? (
                          <div className="inline-flex flex-col items-center gap-0.5">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                              <CheckCircle2 className="w-3 h-3" />
                              Ter-ekstrak
                            </span>
                            {b.mentahCount > 0 && (
                              <span className="text-[10px] font-semibold text-amber-700">
                                {b.mentahCount} mentah
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="inline-flex px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200 font-bold text-[11px]">
                            Belum Parsing
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="font-bold text-slate-800">{b.dalilCount}</span>
                      </td>
                      <td className="py-3 px-3 hidden md:table-cell whitespace-nowrap">
                        {timeInfo ? (
                          <div className="leading-tight">
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded text-[9px] font-bold uppercase mr-1 ${
                                timeInfo.isEdited
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {timeInfo.badge}
                            </span>
                            <span className="font-mono font-bold text-slate-700">
                              {timeInfo.time}
                            </span>
                            <div className="text-[10px] text-slate-400">{timeInfo.date}</div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td
                        className="py-3 pl-3 pr-4 text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setSelectedBrosurId(b.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                              isSelected
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-700'
                            }`}
                          >
                            <Eye className="w-3 h-3" />
                            <span>{isSelected ? 'Aktif' : 'Bandingkan'}</span>
                          </button>
                          <Link
                            href={`/admin/data-brosur/edit/${b.id}`}
                            prefetch={false}
                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-emerald-700 transition"
                            title="Edit Brosur"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </Link>
                          <Link
                            href={`/bap/${b.tahun || tahunParam}/${b.slug || b.id}`}
                            prefetch={false}
                            target="_blank"
                            className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:text-emerald-700 transition"
                            title="Buka Halaman Publik"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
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
        <div className="px-4 py-3 bg-slate-50/70 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div>
            Menampilkan{' '}
            <strong className="text-slate-800">
              {filteredBrosurs.length === 0 ? 0 : startIdx + 1}–
              {Math.min(startIdx + limit, filteredBrosurs.length)}
            </strong>{' '}
            dari <strong className="text-slate-800">{filteredBrosurs.length}</strong> brosur
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" /> Prev
            </button>
            <span className="px-3 py-1.5 font-bold text-slate-700">
              {safePage} / {totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold cursor-pointer"
            >
              Next <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Split-View: Kiri Brosur Asli | Kanan Hasil Parsing */}
      {selectedBrosurId && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
          {/* PANEL KIRI: BROSUR ASLI */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <FileText className="w-3.5 h-3.5 text-slate-600" />
                  <span>Kiri • Brosur Asli</span>
                </div>
                <h2 className="text-sm font-bold text-slate-900 truncate mt-0.5">
                  {selectedContent?.judul || selectedBrosurId}
                </h2>
              </div>

              <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                <button
                  type="button"
                  onClick={() => setLeftViewMode('plain')}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    leftViewMode === 'plain'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Teks Rapi
                </button>
                <button
                  type="button"
                  onClick={() => setLeftViewMode('html')}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    leftViewMode === 'html'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  HTML Asli
                </button>
              </div>
            </div>

            <div className="p-5 max-h-[680px] overflow-y-auto text-xs sm:text-sm leading-relaxed text-slate-700">
              {detailLoading ? (
                <div className="py-16 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                  Memuat naskah asli...
                </div>
              ) : !selectedContent ? (
                <p className="text-slate-400 italic">Konten brosur tidak ditemukan.</p>
              ) : leftViewMode === 'html' && selectedContent.konten ? (
                <div
                  className="prose prose-sm max-w-none text-slate-800"
                  dangerouslySetInnerHTML={{
                    __html: stripCommentsAndStyle(selectedContent.konten),
                  }}
                />
              ) : (
                <div className="whitespace-pre-line font-sans text-slate-800">
                  {toCleanPlainText(selectedContent.teks_bersih || selectedContent.konten || '') || (
                    <span className="italic text-slate-400">(Naskah kosong)</span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* PANEL KANAN: HASIL PARSING */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden flex flex-col">
            <div className="p-4 border-b border-slate-200 bg-emerald-50/40 flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Kanan • Hasil Parsing ({parsedDalils.length} dalil)</span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  {mentahInSelected > 0
                    ? `${mentahInSelected} dalil berstatus mentah (perlu cek manual)`
                    : parsedDalils.length > 0
                      ? 'Seluruh dalil sudah terverifikasi'
                      : 'Belum ada dalil terekstrak untuk brosur ini'}
                </p>
              </div>

              {mentahInSelected > 0 && (
                <button
                  type="button"
                  onClick={handleVerifyAllInBrosur}
                  disabled={verifyingAll}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  {verifyingAll ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5" />
                  )}
                  <span>Verifikasi Semua</span>
                </button>
              )}
            </div>

            <div className="p-4 max-h-[680px] overflow-y-auto space-y-3 bg-slate-50/40">
              {detailLoading ? (
                <div className="py-16 text-center text-slate-400">
                  <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-emerald-600" />
                  Memuat hasil parsing...
                </div>
              ) : parsedDalils.length === 0 ? (
                <div className="py-16 text-center text-slate-400 space-y-2">
                  <Sparkles className="w-8 h-8 mx-auto text-slate-300" />
                  <p className="text-sm font-semibold text-slate-600">
                    Belum ada hasil parsing untuk brosur ini
                  </p>
                  <p className="text-xs text-slate-400">
                    Brosur ini mungkin pengumuman tanpa dalil atau belum diekstrak.
                  </p>
                </div>
              ) : (
                parsedDalils.map((d, idx) => (
                  <div
                    key={d.id}
                    className="bg-white rounded-xl border border-slate-200/80 p-4 space-y-2.5 shadow-2xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-mono text-[11px] font-bold">
                          #{idx + 1}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                            d.sumber_jenis === 'quran'
                              ? 'bg-teal-50 text-teal-700 border border-teal-200/70'
                              : 'bg-indigo-50 text-indigo-700 border border-indigo-200/70'
                          }`}
                        >
                          {d.sumber_jenis === 'quran' ? "Al-Qur'an" : 'Hadits'}
                        </span>
                        {d.rawi_kitab && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[11px] font-semibold">
                            {d.rawi_kitab}
                          </span>
                        )}
                        {d.status_hadist === 'mentah' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
                            <Clock className="w-3 h-3" />
                            Mentah
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            <CheckCircle2 className="w-3 h-3" />
                            Terverifikasi
                          </span>
                        )}
                      </div>

                      {d.status_hadist === 'mentah' && (
                        <button
                          type="button"
                          onClick={() => handleVerifyOne(d.id)}
                          disabled={verifyingId === d.id}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-bold transition cursor-pointer disabled:opacity-50"
                        >
                          {verifyingId === d.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-3 h-3" />
                          )}
                          <span>Verifikasi</span>
                        </button>
                      )}
                    </div>

                    {d.kutipan_arab && d.kutipan_arab !== '-' && (
                      <div
                        dir="rtl"
                        className="p-3 rounded-lg bg-slate-50 border border-slate-100 text-right text-base leading-loose text-slate-900 font-serif"
                      >
                        {d.kutipan_arab}
                      </div>
                    )}

                    {d.terjemahan && (
                      <p className="text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                        {d.terjemahan}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-1 border-t border-slate-100 text-[11px] text-slate-500">
                      {d.nama_surat && (
                        <span>
                          Surah: <strong className="text-slate-700">{d.nama_surat}</strong>{' '}
                          {d.no_ayat ? `(${d.no_ayat})` : ''}
                        </span>
                      )}
                      {d.juz && (
                        <span>
                          Juz: <strong className="text-slate-700">{d.juz}</strong>
                        </span>
                      )}
                      {d.halaman && (
                        <span>
                          Hal: <strong className="text-slate-700">{d.halaman}</strong>
                        </span>
                      )}
                      {d.no_hadist && (
                        <span>
                          No: <strong className="text-slate-700">{d.no_hadist}</strong>
                        </span>
                      )}
                      {d.rawi_teratas && (
                        <span>
                          Sahabat: <strong className="text-slate-700">{d.rawi_teratas}</strong>
                        </span>
                      )}
                      {d.perawi_sumber && (
                        <span>
                          Sumber: <strong className="text-slate-700">{d.perawi_sumber}</strong>
                        </span>
                      )}
                    </div>

                    {d.catatan && (
                      <div className="text-[10px] text-amber-700 bg-amber-50/70 px-2.5 py-1 rounded-md">
                        {d.catatan}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
