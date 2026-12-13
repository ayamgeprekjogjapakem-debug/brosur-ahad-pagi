'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { createClient } from '@/utils/supabase/client';
import { showSnackbar } from '@/utils/snackbar';
import { sendHadistSyncPushNotification } from '@/utils/hadistPushNotif';
import {
  Sparkles,
  Loader2,
  X,
  Minimize2,
  Maximize2,
  Square,
  CheckCircle2,
  AlertCircle,
  ArrowUpRight,
  Database,
  Bell,
} from 'lucide-react';

interface CategoryGeneratePipModalProps {
  year: string;
  totalCount: number;
  unparsedCount: number;
  parsedIds: Set<string>;
  onClose: () => void;
  onCompleted: () => void;
}

const isQuotaError = (msg: string): boolean => {
  const lower = msg.toLowerCase();
  return (
    lower.includes('exceededbudget') ||
    lower.includes('budget') ||
    lower.includes('422') ||
    lower.includes('quota') ||
    lower.includes('insufficient') ||
    lower.includes('rate limit')
  );
};

const formatDuration = (ms: number): string => {
  const sec = Math.max(1, Math.round(ms / 1000));
  if (sec < 60) return `~${sec} dtk`;
  const mins = Math.floor(sec / 60);
  const rem = sec % 60;
  return rem > 0 ? `~${mins}m ${rem}d` : `~${mins} mnt`;
};

export default function CategoryGeneratePipModal({
  year,
  totalCount,
  unparsedCount,
  parsedIds,
  onClose,
  onCompleted,
}: CategoryGeneratePipModalProps) {
  const supabase = useMemo(() => createClient(), []);
  const cancelRef = useRef(false);

  const [isMinimized, setIsMinimized] = useState(false);
  const [targetStatus, setTargetStatus] = useState<'terverifikasi' | 'mentah'>('terverifikasi');
  const [scopeMode, setScopeMode] = useState<'unparsed' | 'all'>(
    unparsedCount > 0 ? 'unparsed' : 'all'
  );
  const [notifyFlutterUsers, setNotifyFlutterUsers] = useState(true);

  const [isRunning, setIsRunning] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const [wasStopped, setWasStopped] = useState(false);
  const [current, setCurrent] = useState(0);
  const [total, setTotal] = useState(0);
  const [savedBrosurs, setSavedBrosurs] = useState(0);
  const [savedDalils, setSavedDalils] = useState(0);
  const [failedCount, setFailedCount] = useState(0);
  const [dbVerifiedCount, setDbVerifiedCount] = useState<number | null>(null);
  const [pushNotifBanner, setPushNotifBanner] = useState<{ status: string; message: string } | null>(null);
  const [currentLabel, setCurrentLabel] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startedAtRef = useRef<number>(0);

  useEffect(() => {
    if (!isRunning) return;
    const t = setInterval(() => {
      setElapsedMs(Date.now() - startedAtRef.current);
    }, 500);
    return () => clearInterval(t);
  }, [isRunning]);

  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0;
  const etaLabel =
    isRunning && current > 0 && current < total
      ? formatDuration((elapsedMs / current) * (total - current))
      : null;

  const handleStop = () => {
    cancelRef.current = true;
    setWasStopped(true);
    setCurrentLabel('Menghentikan setelah brosur aktif selesai disimpan...');
  };

  const handleStart = async () => {
    if (isRunning) return;
    cancelRef.current = false;
    setIsRunning(true);
    setIsFinished(false);
    setWasStopped(false);
    setCurrent(0);
    setSavedBrosurs(0);
    setSavedDalils(0);
    setFailedCount(0);
    setDbVerifiedCount(null);
    setPushNotifBanner(null);
    setErrorBanner(null);
    setCurrentLabel(`Mengambil daftar brosur ${year}...`);
    startedAtRef.current = Date.now();
    setElapsedMs(0);

    try {
      const allRows: { id: string; judul: string }[] = [];
      let from = 0;
      const step = 1000;
      while (true) {
        const { data, error } = await supabase
          .from('brosur')
          .select('id, judul')
          .eq('tahun', year)
          .order('judul', { ascending: true })
          .range(from, from + step - 1);
        if (error) throw new Error(error.message);
        if (!data || data.length === 0) break;
        allRows.push(...data);
        if (data.length < step) break;
        from += step;
      }

      const queue =
        scopeMode === 'unparsed'
          ? allRows.filter((b) => !parsedIds.has(b.id))
          : allRows;

      if (queue.length === 0) {
        setTotal(0);
        setIsRunning(false);
        setIsFinished(true);
        setCurrentLabel('Semua brosur di kategori ini sudah ter-ekstrak.');
        return;
      }

      setTotal(queue.length);

      let nextIdx = 0;
      let doneCount = 0;
      let localSavedBrosurs = 0;
      let localSavedDalils = 0;
      let localFailed = 0;
      const savedIds: string[] = [];
      const zeroReasons: string[] = [];
      const concurrency = 4;

      const processOne = async (bro: { id: string; judul: string }) => {
        for (let attempt = 1; attempt <= 2; attempt++) {
          if (cancelRef.current) return;
          setCurrentLabel(
            `${bro.judul || bro.id}${attempt > 1 ? ' (Ulang)' : ''}`
          );
          try {
            const res = await fetch('/api/hadist/generate-ai', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                brosur_id: bro.id,
                judul: bro.judul,
                status_hadist: targetStatus,
                auto_save: true,
                replace_existing: true,
                skip_if_unchanged: scopeMode === 'unparsed',
              }),
            });
            const data = await res.json();
            if (res.ok) {
              if (Array.isArray(data.items) && data.items.length > 0 && !data.skipped) {
                localSavedBrosurs++;
                localSavedDalils += Number(data.savedCount || data.items.length);
                savedIds.push(bro.id);
                setSavedBrosurs(localSavedBrosurs);
                setSavedDalils(localSavedDalils);
                if (localSavedBrosurs % 5 === 0) {
                  onCompleted();
                }
              } else if (!data.skipped) {
                zeroReasons.push(
                  `${bro.judul || bro.id}: ${data.message || 'Tidak ditemukan indikasi dalil Al-Qur\'an/Hadits.'}`
                );
              }
              if (data.partial && data.partial_error && isQuotaError(data.partial_error)) {
                cancelRef.current = true;
                setWasStopped(true);
                setErrorBanner(
                  `Kuota AI habis di tengah proses. ${localSavedBrosurs} brosur yang sudah selesai tetap tersimpan di database.`
                );
              }
              return;
            }
            const errMsg = data?.error || `HTTP ${res.status}`;
            if (isQuotaError(errMsg)) {
              cancelRef.current = true;
              setWasStopped(true);
              setErrorBanner(
                `Proses dihentikan karena batas kuota AI (${errMsg}). ${localSavedBrosurs} brosur sebelumnya tetap tersimpan di database.`
              );
              return;
            }
            if (attempt === 2) {
              localFailed++;
              setFailedCount(localFailed);
            }
          } catch {
            if (attempt === 2) {
              localFailed++;
              setFailedCount(localFailed);
            }
          }
          if (attempt < 2) await new Promise((r) => setTimeout(r, 300));
        }
      };

      const workers = Array.from(
        { length: Math.min(concurrency, queue.length) },
        async () => {
          while (!cancelRef.current) {
            const idx = nextIdx++;
            if (idx >= queue.length) break;
            await processOne(queue[idx]);
            doneCount++;
            setCurrent(doneCount);
          }
        }
      );

      await Promise.all(workers);

      // Verifikasi langsung ke tabel hadist_brosur di database Supabase
      let verifiedDbRows = 0;
      if (savedIds.length > 0) {
        try {
          for (let i = 0; i < savedIds.length; i += 200) {
            const chunk = savedIds.slice(i, i + 200);
            const { count } = await supabase
              .from('hadist_brosur')
              .select('id', { count: 'exact', head: true })
              .in('brosur_id', chunk);
            if (typeof count === 'number') verifiedDbRows += count;
          }
          setDbVerifiedCount(verifiedDbRows);
        } catch (_) {}
      }

      // Auto-reload tabel Kategori / Tahun di halaman belakang
      onCompleted();

      // Push Notifikasi Unduhan Flutter (jika diaktifkan dan ada dalil tersimpan)
      if (notifyFlutterUsers && localSavedDalils > 0) {
        try {
          const pushResult = await sendHadistSyncPushNotification({
            kind: 'extract',
            itemCount: localSavedDalils,
            brosurCount: localSavedBrosurs,
            sampleTitle: `${year} (${localSavedBrosurs} brosur)`,
          });
          setPushNotifBanner(pushResult);
        } catch (_) {}
      }

      setIsFinished(true);

      if (cancelRef.current) {
        showSnackbar({
          variant: 'warning',
          title: `Ekstraksi ${year} Dihentikan`,
          message:
            localSavedBrosurs > 0
              ? `${localSavedBrosurs} brosur (${verifiedDbRows || localSavedDalils} dalil) terverifikasi tersimpan di database.`
              : 'Proses dihentikan sebelum ada brosur baru tersimpan.',
        });
      } else if (localSavedDalils === 0 && localFailed === 0) {
        const reasonText =
          zeroReasons[0] ||
          `Tidak ditemukan indikasi dalil Al-Qur'an/Hadits pada brosur ${year} (atau naskah berisi kaidah/teks kosong).`;
        setErrorBanner(reasonText);
        showSnackbar({
          variant: 'warning',
          title: `0 Dalil Diekstrak (${year})`,
          message: reasonText,
        });
      } else {
        showSnackbar({
          variant: 'success',
          title: `Ekstraksi ${year} Selesai`,
          message: `${localSavedBrosurs} brosur (${verifiedDbRows || localSavedDalils} dalil) terverifikasi masuk ke database.`,
        });
      }
    } catch (err: any) {
      const msg = err?.message || 'Gagal menjalankan AI Generator.';
      setErrorBanner(msg);
      setIsFinished(true);
      showSnackbar({
        variant: 'error',
        title: `Gagal Ekstraksi ${year}`,
        message: msg,
      });
    } finally {
      setIsRunning(false);
    }
  };

  // Mode PiP (Floating Mini Progress Widget di pojok kanan bawah)
  if (isMinimized) {
    return (
      <div className="fixed bottom-5 right-5 z-50 w-80 bg-white rounded-2xl border border-slate-200 shadow-2xl p-3.5 animate-in slide-in-from-bottom-4 duration-200">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2 min-w-0">
            {isRunning ? (
              <Loader2 className="w-4 h-4 animate-spin text-amber-600 shrink-0" />
            ) : errorBanner ? (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span className="text-xs font-extrabold text-slate-900 truncate">
              AI Generator • {year}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {total > 0 && (
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">
                {pct}%
              </span>
            )}
            <button
              type="button"
              onClick={() => setIsMinimized(false)}
              title="Perbesar Popup"
              className="p-1 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <Maximize2 size={13} />
            </button>
            {isRunning ? (
              <button
                type="button"
                onClick={handleStop}
                title="Hentikan Proses"
                className="p-1 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Square size={13} className="fill-current" />
              </button>
            ) : (
              <button
                type="button"
                onClick={onClose}
                title="Tutup"
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X size={13} />
              </button>
            )}
          </div>
        </div>

        <div className="w-full h-1.5 rounded-full bg-slate-100 overflow-hidden mb-2">
          <div
            className={`h-full transition-all duration-300 ${
              isRunning ? 'bg-amber-500' : 'bg-emerald-600'
            }`}
            style={{ width: `${pct}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
          <span>
            {current} / {total} brosur
          </span>
          <span className="text-emerald-700 font-bold">{savedDalils} dalil tersimpan</span>
        </div>
        {currentLabel && (
          <p className="text-[10px] text-slate-400 truncate mt-1">{currentLabel}</p>
        )}
      </div>
    );
  }

  // Mode Popup Modal Lengkap
  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-white rounded-3xl max-w-lg w-full border border-slate-200/90 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
              <Sparkles size={18} />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-slate-900 truncate">
                AI Generator Dalil — {year}
              </h3>
              <p className="text-[11px] text-slate-500">
                {unparsedCount} belum diparsing dari {totalCount} brosur
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setIsMinimized(true)}
              title="Minimize ke PiP"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70 transition cursor-pointer"
            >
              <Minimize2 size={15} />
            </button>
            <button
              type="button"
              onClick={() => {
                if (isRunning) {
                  setIsMinimized(true);
                } else {
                  onClose();
                }
              }}
              title={isRunning ? 'Kecilkan ke PiP' : 'Tutup'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 transition cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {/* Jaminan Auto-Save */}
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80 flex items-start gap-2.5 text-xs text-emerald-900">
            <Database size={15} className="text-emerald-700 shrink-0 mt-0.5" />
            <p className="leading-relaxed text-[11px]">
              <strong>Auto-Simpan DB aktif per brosur:</strong> Setiap brosur yang selesai diekstrak langsung tersimpan ke database. Bila dihentikan atau kuota AI habis, hasil sebelumnya tetap aman.
            </p>
          </div>

          {/* Opsi sebelum mulai */}
          {!isRunning && !isFinished && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Target Brosur
                  </label>
                  <select
                    value={scopeMode}
                    onChange={(e) => setScopeMode(e.target.value as 'unparsed' | 'all')}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <option value="unparsed">
                      Belum Diparsing ({unparsedCount})
                    </option>
                    <option value="all">Semua Brosur ({totalCount})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 mb-1">
                    Status Simpan
                  </label>
                  <select
                    value={targetStatus}
                    onChange={(e) =>
                      setTargetStatus(e.target.value as 'terverifikasi' | 'mentah')
                    }
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 cursor-pointer"
                  >
                    <option value="terverifikasi">Terverifikasi</option>
                    <option value="mentah">Mentah (Draft)</option>
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={notifyFlutterUsers}
                  onChange={(e) => setNotifyFlutterUsers(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                />
                <Bell size={13} className="text-emerald-600" />
                <span>Kirim Notif Unduhan Flutter setelah selesai</span>
              </label>
            </div>
          )}

          {/* Progress Bar Section */}
          {(isRunning || isFinished) && (
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  {isRunning ? (
                    <>
                      <Loader2 size={14} className="animate-spin text-amber-600" />
                      <span>Sedang Memproses...</span>
                    </>
                  ) : wasStopped ? (
                    <>
                      <AlertCircle size={14} className="text-amber-600" />
                      <span>Dihentikan (Hasil Tersimpan)</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 size={14} className="text-emerald-600" />
                      <span>Ekstraksi Selesai</span>
                    </>
                  )}
                </span>
                {total > 0 && (
                  <span className="font-extrabold text-slate-900">
                    {current} / {total} ({pct}%)
                  </span>
                )}
              </div>

              <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    isRunning ? 'bg-amber-500' : 'bg-emerald-600'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                <span>
                  <strong className="text-emerald-700">{savedBrosurs}</strong> brosur •{' '}
                  <strong className="text-emerald-700">{savedDalils}</strong> dalil tersimpan
                  {failedCount > 0 && (
                    <>
                      {' '}
                      • <strong className="text-rose-600">{failedCount}</strong> gagal
                    </>
                  )}
                </span>
                {etaLabel && <span className="font-semibold">Sisa: {etaLabel}</span>}
              </div>

              {currentLabel && (
                <p className="text-[11px] text-slate-500 truncate">{currentLabel}</p>
              )}

              {dbVerifiedCount !== null && (
                <div className="pt-2 border-t border-slate-200/70 flex items-center gap-1.5 text-[11px] font-bold text-emerald-700">
                  <CheckCircle2 size={13} className="shrink-0" />
                  <span>
                    Terverifikasi di Database: {dbVerifiedCount.toLocaleString('id-ID')} dalil aktif tersimpan
                  </span>
                </div>
              )}
            </div>
          )}

          {pushNotifBanner && (
            <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs flex items-center gap-2">
              <Bell size={14} className="shrink-0 text-sky-700" />
              <span className="font-semibold">{pushNotifBanner.message}</span>
            </div>
          )}

          {errorBanner && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs leading-relaxed">
              {errorBanner}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-100 bg-slate-50/50 flex items-center justify-between gap-2">
          <Link
            href={`/admin/data-brosur/generate?tahun=${encodeURIComponent(year)}`}
            prefetch={false}
            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-emerald-700 transition"
          >
            <span>Buka Halaman Penuh</span>
            <ArrowUpRight size={13} />
          </Link>

          <div className="flex items-center gap-2">
            {isRunning ? (
              <>
                <button
                  type="button"
                  onClick={() => setIsMinimized(true)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
                >
                  Kecilkan ke PiP
                </button>
                <button
                  type="button"
                  onClick={handleStop}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Square size={12} className="fill-current" />
                  <span>Hentikan</span>
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-600 transition cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="button"
                  onClick={handleStart}
                  disabled={scopeMode === 'unparsed' && unparsedCount === 0}
                  className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Sparkles size={14} />
                  <span>{isFinished ? 'Jalankan Ulang' : 'Mulai Ekstrak AI'}</span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
