'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Edit3,
  ExternalLink,
  Loader2,
  RefreshCw,
  ScrollText,
  Sparkles,
  Tags,
  Trash2,
  X,
} from 'lucide-react';
import { createClient } from '@/utils/supabase/client';
import { showSnackbar } from '@/utils/snackbar';
import { sendHadistSyncPushNotification } from '@/utils/hadistPushNotif';
import { buildBrosurPublicHref } from '@/utils/temaSlugHelper';

export default function BrosurGenerateDetailPage() {
  const params = useParams();
  const router = useRouter();
  const brosurId = decodeURIComponent(String(params?.id || ''));
  const supabase = useMemo(() => createClient(), []);

  const [loading, setLoading] = useState(true);
  const [brosur, setBrosur] = useState<any>(null);
  const [dalils, setDalils] = useState<any[]>([]);
  const [regenerating, setRegenerating] = useState(false);

  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [titleInput, setTitleInput] = useState('');
  const [savingTitle, setSavingTitle] = useState(false);

  const fetchDetail = useCallback(async () => {
    if (!brosurId) return;
    setLoading(true);
    try {
      const [{ data: bData, error: bErr }, { data: hData, error: hErr }] = await Promise.all([
        supabase
          .from('brosur')
          .select('id, judul, tahun, slug, teks_bersih, folders(name)')
          .eq('id', brosurId)
          .maybeSingle(),
        supabase
          .from('hadist_brosur')
          .select('id, sumber_jenis, nama_surat, no_ayat, rawi_kitab, juz, halaman, no_hadist, rawi_teratas, perawi_sumber, kutipan_arab, terjemahan, catatan, status_hadist, kelompok_hadist(id, nama_kelompok, warna_badge)')
          .eq('brosur_id', brosurId)
          .order('id', { ascending: true }),
      ]);

      if (bErr) throw bErr;
      if (hErr) throw hErr;

      setBrosur(bData || null);
      setTitleInput(bData?.judul || '');
      setDalils(hData || []);
    } catch (err: any) {
      showSnackbar({
        title: 'Gagal Memuat Detail Brosur',
        message: err?.message || 'Terjadi kesalahan saat mengambil data.',
        variant: 'error',
      });
    } finally {
      setLoading(false);
    }
  }, [brosurId, supabase]);

  useEffect(() => {
    fetchDetail();
  }, [fetchDetail]);

  const handleSaveTitle = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = titleInput.trim();
    if (!trimmed || !brosur?.id) return;
    setSavingTitle(true);
    try {
      const res = await fetch('/api/brosur/rename', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: brosur.id, judul: trimmed }),
      });
      const json = await res.json();
      if (!res.ok || !json?.success) throw new Error(json?.error || 'Gagal menyimpan judul');

      setBrosur((prev: any) => (prev ? { ...prev, judul: trimmed } : prev));
      setIsEditingTitle(false);
      showSnackbar({
        title: 'Judul Brosur Diperbarui',
        message: `Judul berhasil diubah menjadi "${trimmed}".`,
        variant: 'success',
      });
    } catch (err: any) {
      showSnackbar({
        title: 'Gagal Menyimpan Judul',
        message: err?.message || 'Terjadi kesalahan.',
        variant: 'error',
      });
    } finally {
      setSavingTitle(false);
    }
  };

  const handleRegenerateAI = async () => {
    if (!brosur?.id) return;
    if (!window.confirm(`Generate ulang dalil dari "${brosur.judul}" menggunakan DeepSeek AI?`)) {
      return;
    }
    setRegenerating(true);
    try {
      const res = await fetch('/api/hadist/generate-ai', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          brosur_id: brosur.id,
          judul: brosur.judul,
          teks_bersih: brosur.teks_bersih || '',
          status_hadist: 'terverifikasi',
          auto_save: true,
          replace_existing: true,
          skip_if_unchanged: false,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Gagal memanggil AI');

      const savedCount = data.savedCount ?? data.items?.length ?? 0;
      await fetchDetail();
      if (savedCount > 0) {
        await sendHadistSyncPushNotification({
          kind: 'adjust',
          itemCount: savedCount,
          brosurCount: 1,
          sampleTitle: brosur.judul,
        });
      }
      showSnackbar({
        title: data.partial ? `Tersimpan Parsial (${savedCount} Dalil)` : 'Re-Generate AI Selesai',
        message: `${savedCount} dalil tersimpan untuk "${brosur.judul}".`,
        variant: data.partial ? 'warning' : 'success',
      });
    } catch (err: any) {
      showSnackbar({
        title: 'Gagal Re-Generate AI',
        message: err?.message || 'Terjadi kesalahan.',
        variant: 'error',
      });
    } finally {
      setRegenerating(false);
    }
  };

  const handleDeleteDalil = async (id: string) => {
    if (!window.confirm('Hapus dalil ini dari database?')) return;
    try {
      const res = await fetch(`/api/hadist/items?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        throw new Error(d?.error || 'Gagal menghapus dalil');
      }
      setDalils((prev) => prev.filter((item) => item.id !== id));
      await sendHadistSyncPushNotification({
        kind: 'delete',
        itemCount: 1,
        brosurCount: 1,
        sampleTitle: brosur?.judul,
      });
      showSnackbar({
        title: 'Dalil Dihapus',
        message: 'Data dalil berhasil dihapus dan notifikasi sync dikirim.',
        variant: 'success',
      });
    } catch (err: any) {
      showSnackbar({
        title: 'Gagal Menghapus Dalil',
        message: err?.message || 'Terjadi kesalahan.',
        variant: 'error',
      });
    }
  };

  if (loading) {
    return (
      <div className="p-8 flex flex-col items-center justify-center min-h-[60vh] gap-3 text-slate-500">
        <Loader2 className="w-7 h-7 animate-spin text-emerald-600" />
        <span className="text-xs font-medium">Memuat detail brosur...</span>
      </div>
    );
  }

  if (!brosur) {
    return (
      <div className="p-8 max-w-3xl mx-auto space-y-4 text-center">
        <p className="text-sm font-semibold text-slate-600">Brosur tidak ditemukan.</p>
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-bold cursor-pointer"
        >
          <ArrowLeft size={14} /> Kembali
        </button>
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 max-w-5xl mx-auto space-y-5 pb-20">
      {/* Top Navigation */}
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <button
          type="button"
          onClick={() => router.back()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition cursor-pointer"
        >
          <ArrowLeft size={14} />
          <span>Kembali ke Generator</span>
        </button>

        <div className="flex items-center gap-2">
          <Link
            href={buildBrosurPublicHref(brosur)}
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:text-emerald-700 hover:border-emerald-300 transition"
          >
            <span>Buka Halaman Publik</span>
            <ExternalLink size={13} />
          </Link>
          <button
            type="button"
            onClick={handleRegenerateAI}
            disabled={regenerating}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold transition cursor-pointer"
          >
            {regenerating ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />}
            <span>{regenerating ? 'Memproses AI...' : 'Generate Ulang AI'}</span>
          </button>
        </div>
      </div>

      {/* Header Brosur Card */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6 space-y-3">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200/70">
            Tahun {brosur.tahun}
          </span>
          {brosur.folders?.name && (
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
              {brosur.folders.name}
            </span>
          )}
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
            {dalils.length} Dalil Tersimpan
          </span>
        </div>

        {isEditingTitle ? (
          <form onSubmit={handleSaveTitle} className="flex items-center gap-2 flex-wrap">
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              className="flex-1 min-w-[240px] px-3 py-2 text-sm font-bold bg-slate-50 border border-emerald-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
              autoFocus
            />
            <button
              type="submit"
              disabled={savingTitle}
              className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-emerald-700 text-white text-xs font-bold hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
            >
              {savingTitle ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />}
              <span>Simpan</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setIsEditingTitle(false);
                setTitleInput(brosur.judul);
              }}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <X size={13} />
              <span>Batal</span>
            </button>
          </form>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
              {brosur.judul}
            </h1>
            <button
              type="button"
              onClick={() => setIsEditingTitle(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/60 transition shrink-0 cursor-pointer"
            >
              <Edit3 size={13} />
              <span>Edit Judul</span>
            </button>
          </div>
        )}

        <p className="text-[11px] font-mono text-slate-400">ID: {brosur.id}</p>
      </div>

      {/* Daftar Dalil Hasil Ekstraksi */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800 flex items-center gap-2">
            <ScrollText size={16} className="text-emerald-700" />
            <span>Daftar Dalil Al-Qur&apos;an &amp; Hadits ({dalils.length})</span>
          </h2>
        </div>

        {dalils.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
            <Sparkles className="w-8 h-8 text-slate-300 mx-auto" />
            <p className="text-xs text-slate-500">
              Belum ada dalil terekstrak untuk brosur ini. Klik <strong>Generate Ulang AI</strong> di atas untuk mengekstrak.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {dalils.map((d, idx) => (
              <div
                key={d.id}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 space-y-3 hover:border-emerald-200 transition"
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-[11px] font-mono font-bold text-slate-400">
                      #{idx + 1}
                    </span>
                    <span
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                        d.sumber_jenis === 'quran'
                          ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                          : 'bg-sky-50 text-sky-800 border-sky-200'
                      }`}
                    >
                      <BookOpen size={10} className="inline mr-1" />
                      {d.rawi_kitab || (d.sumber_jenis === 'quran' ? "Al-Qur'an" : 'Sumber Tidak Dikenal')}
                    </span>
                    {d.sumber_jenis === 'quran' && d.nama_surat && (
                      <span className="text-[11px] font-semibold text-emerald-700">
                        QS. {d.nama_surat}{d.no_ayat ? ` : ${d.no_ayat}` : ''}
                      </span>
                    )}
                    {d.juz && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                        Juz {d.juz}
                      </span>
                    )}
                    {d.halaman && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-600 font-medium">
                        Hal {d.halaman}
                      </span>
                    )}
                    {d.no_hadist && d.sumber_jenis !== 'quran' && (
                      <span className="text-[11px] px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold">
                        No. {d.no_hadist}
                      </span>
                    )}
                    {d.kelompok_hadist?.nama_kelompok && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                        <Tags size={10} />
                        {d.kelompok_hadist.nama_kelompok}
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteDalil(d.id)}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition cursor-pointer"
                    title="Hapus dalil ini"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>

                {d.kutipan_arab && d.kutipan_arab !== '-' && (
                  <p
                    dir="rtl"
                    style={{ fontFamily: 'var(--font-scheherazade), var(--font-amiri), serif' }}
                    className="text-right text-2xl leading-[2.2] text-slate-900"
                  >
                    {d.kutipan_arab}
                  </p>
                )}

                {d.terjemahan && (
                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {d.terjemahan}
                  </p>
                )}

                {(d.perawi_sumber || d.catatan) && (
                  <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-1">
                    {d.perawi_sumber && <p><strong>Sumber:</strong> {d.perawi_sumber}</p>}
                    {d.catatan && <p><strong>Catatan:</strong> {d.catatan}</p>}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
