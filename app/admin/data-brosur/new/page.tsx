'use client';

import React, { useState, useEffect, useMemo, Suspense } from 'react';
import { createClient } from '@/utils/supabase/client';
import {
  Loader2, ArrowLeft, Save, FolderArchive, Sparkles, Calendar, Type,
  Link as LinkIcon, CheckCircle2, ChevronDown, BellRing, Plus, X
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import RichTextEditor from '@/app/admin/components/RichTextEditor';
import { buildBrosurSlug, buildCategorySlug, slugifyText, sortCategoriesAndYears } from '@/utils/slug';

function stripHtmlToCleanText(html: string): string {
  return (html || '')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6])[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&amp;/gi, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function CreateBrosurForm() {
  const currentYear = new Date().getFullYear();
  const [folderId, setFolderId] = useState('');
  const [tahun, setTahun] = useState(currentYear.toString());
  const [judul, setJudul] = useState('');
  const [slug, setSlug] = useState('');
  const [konten, setKonten] = useState('');
  const [sendPushNotif, setSendPushNotif] = useState(true);

  const [folders, setFolders] = useState<any[]>([]);
  const [foldersLoading, setFoldersLoading] = useState(true);
  const [availableYears, setAvailableYears] = useState<string[]>(() => {
    const list: string[] = [];
    for (let y = currentYear + 1; y >= 1995; y--) {
      list.push(String(y));
    }
    return list;
  });
  const [loading, setLoading] = useState(false);
  const [parsingLoading, setParsingLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isSlugManuallyEdited, setIsSlugManuallyEdited] = useState(false);

  // Quick add koleksi modal
  const [showAddFolder, setShowAddFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [savingFolder, setSavingFolder] = useState(false);

  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const searchParams = useSearchParams();
  const pdfFile = searchParams?.get('pdf');
  const qTahun = searchParams?.get('tahun');
  const qFolder = searchParams?.get('folder');

  // Pre-fill tahun dari URL search params jika ada
  useEffect(() => {
    if (qTahun && /^\d{4}$/.test(qTahun)) {
      setTahun(qTahun);
    }
  }, [qTahun]);

  // Load Daftar Tahun Terbit
  useEffect(() => {
    const fetchYears = async () => {
      try {
        const allYears = new Set<number>();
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
              if (d.tahun) allYears.add(d.tahun);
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

        const nowYear = new Date().getFullYear();
        allYears.add(nowYear);
        allYears.add(nowYear + 1);

        if (qTahun) {
          allYears.add(qTahun.trim() as any);
        }

        const sorted = sortCategoriesAndYears(Array.from(allYears).map(String));
        setAvailableYears(sorted);
      } catch (err) {
        console.error('Error fetching years in new form:', err);
      }
    };

    fetchYears();
  }, [supabase, qTahun]);

  // Load Koleksi Tematik (Folder) - jangan auto-pilih agar admin memilih koleksi terlebih dahulu kecuali ada ?folder=
  useEffect(() => {
    const fetchFolders = async () => {
      setFoldersLoading(true);
      try {
        const { data } = await supabase.from('folders').select('id, name').order('name');
        if (data && data.length > 0) {
          setFolders(data);
          if (qFolder && data.some((f: any) => f.id === qFolder)) {
            setFolderId(qFolder);
          }
        }
      } finally {
        setFoldersLoading(false);
      }
    };
    fetchFolders();
  }, [supabase, qFolder]);

  // Handle PDF Parsing jika datang dari upload PDF
  useEffect(() => {
    if (pdfFile) {
      const baseName = pdfFile.replace(/\.pdf$/i, '');
      const yearMatch = baseName.match(/^(\d{4})/);

      let initialTahun = new Date().getFullYear().toString();
      if (yearMatch) {
        initialTahun = yearMatch[1];
        setTahun(initialTahun);
      }

      const parsedJudul = baseName.replace(/[-_]/g, ' ');
      setJudul(parsedJudul);

      setSlug(buildBrosurSlug(parsedJudul));

      setParsingLoading(true);
      const parsePdf = async () => {
        try {
          const res = await fetch('/api/parse-pdf', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ fileName: pdfFile })
          });
          const data = await res.json();
          if (res.ok && data.html) {
            setKonten(data.html);
          } else {
            setKonten(`<p>Gagal memparsing teks PDF: ${data?.error || 'Kesalahan server'}</p>`);
          }
        } catch (e: any) {
          setKonten(`<p>Error saat memparsing teks PDF: ${e?.message || 'Gagal terhubung ke server'}</p>`);
        } finally {
          setParsingLoading(false);
        }
      };

      parsePdf();
    }
  }, [pdfFile]);

  const handleQuickAddFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newFolderName.trim();
    if (!name) return;

    setSavingFolder(true);
    try {
      const slugVal = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');
      const { data, error } = await supabase
        .from('folders')
        .insert({ name, slug: slugVal })
        .select('id, name')
        .single();

      if (error) {
        alert(`Gagal membuat koleksi: ${error.message}`);
      } else if (data) {
        setFolders(prev => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
        setFolderId(data.id);
        setNewFolderName('');
        setShowAddFolder(false);
      }
    } finally {
      setSavingFolder(false);
    }
  };

  // Update slug otomatis saat judul atau tahun berubah kecuali jika diedit manual
  const handleJudulChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setJudul(val);

    if (!isSlugManuallyEdited) {
      setSlug(buildBrosurSlug(val));
    }
  };

  const handleTahunChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const val = e.target.value;
    setTahun(val);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    if (!folderId) {
      setErrorMsg('Langkah 1: Harap pilih Koleksi Tematik terlebih dahulu.');
      setLoading(false);
      return;
    }

    if (!tahun.trim()) {
      setErrorMsg('Langkah 2: Harap pilih Tahun Terbit terlebih dahulu.');
      setLoading(false);
      return;
    }

    if (!judul.trim() || !slug.trim() || !konten.trim()) {
      setErrorMsg('Langkah 3: Judul Brosur, Slug, dan Isi Brosur wajib diisi.');
      setLoading(false);
      return;
    }

    const id = `manual_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const cleanText = stripHtmlToCleanText(konten);

    const tahunValue = /^\d+$/.test(tahun.trim()) ? parseInt(tahun.trim(), 10) : tahun.trim();
    const normalizedSlug = slugifyText(slug.trim()) || buildBrosurSlug(judul);

    const { error } = await supabase.from('brosur').insert({
      id,
      judul: judul.trim(),
      tahun: tahunValue,
      slug: normalizedSlug,
      konten: konten.trim(),
      teks_bersih: cleanText || null,
      folder_id: folderId,
    });

    if (error) {
      const extraHint = error.message?.includes('invalid input syntax for type integer')
        ? ' (Kolom brosur.tahun di Supabase masih bertipe integer; jalankan: ALTER TABLE brosur ALTER COLUMN tahun TYPE text USING tahun::text;)'
        : '';
      setErrorMsg(`Gagal menyimpan brosur: ${error.message}${extraHint}`);
      setLoading(false);
    } else {
      let notifWarning = '';
      if (sendPushNotif) {
        try {
          const notifRes = await fetch('/api/notifications/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              targetType: 'topic',
              target: 'brosur_baru',
              title: `Brosur Baru: ${judul.trim()}`,
              body: `Telah terbit edisi tahun ${tahun}. Ketuk untuk membaca materi brosur.`,
              screen: 'detail_brosur',
              slug: slug.trim(),
              itemId: id,
            }),
          });
          const notifJson = await notifRes.json().catch(() => null);
          if (!notifRes.ok || !notifJson?.success) {
            notifWarning = notifJson?.error || 'Push notification FCM gagal dikirim.';
          } else if (notifJson?.mode === 'simulated') {
            notifWarning =
              'Brosur tersimpan, namun Push FCM masih mode simulasi (kredensial Firebase Service Account belum disetel).';
          }
        } catch (notifErr: any) {
          console.warn('Gagal memicu push notification:', notifErr);
          notifWarning = notifErr?.message || 'Gagal menghubungi API notifikasi FCM.';
        }
      }

      const warnQuery = notifWarning
        ? `&notifWarn=${encodeURIComponent(notifWarning)}`
        : '';
      router.push(
        `/admin/data-brosur?success=created&title=${encodeURIComponent(judul.trim())}${warnQuery}`
      );
    }
  };

  const hasFolder = Boolean(folderId);
  const hasTahun = Boolean(tahun);
  const selectedFolderName = folders.find(f => f.id === folderId)?.name;

  return (
    <div className="max-w-5xl mx-auto space-y-6 animate-in fade-in duration-300 pb-16">

      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-zinc-100 pb-5">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/data-brosur"
            className="p-2 -ml-2 text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 rounded-xl transition"
            title="Kembali ke Data Brosur"
          >
            <ArrowLeft size={18} />
          </Link>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-zinc-900">
              Tambah Brosur Baru
            </h1>
            <p className="text-zinc-500 text-xs sm:text-sm mt-0.5">
              Pilih Koleksi Tematik, tentukan Tahun Terbit, lalu isi Judul dan Materi Brosur.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-center">
          <Link
            href="/admin/data-brosur"
            className="px-4 py-2 text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-xl transition"
          >
            Batal
          </Link>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={loading || parsingLoading}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold transition disabled:opacity-50 shadow-sm cursor-pointer"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>Simpan Brosur</span>
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 bg-red-50 border border-red-200/80 text-red-700 rounded-xl text-xs font-medium flex items-center justify-between">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="text-red-500 hover:text-red-800 font-bold px-2">×</button>
        </div>
      )}

      {parsingLoading && (
        <div className="p-3.5 bg-emerald-50 border border-emerald-200/80 text-emerald-800 rounded-xl text-xs font-medium flex items-center gap-2.5">
          <Loader2 size={16} className="animate-spin text-emerald-600" />
          <span>Sedang mengekstrak teks isi dari berkas PDF ke editor, mohon tunggu sebentar...</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">

        {/* Langkah Berurutan: 1. Koleksi Tematik -> 2. Tahun Terbit -> 3. Judul Brosur */}
        <div className="bg-white border border-zinc-200/80 rounded-2xl p-5 space-y-5 shadow-2xs">

          {/* STEP 1: MEMILIH KOLEKSI TEMATIK DULU */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-2 text-xs font-bold text-zinc-800">
                <span className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] font-extrabold ${
                  hasFolder ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-white'
                }`}>
                  1
                </span>
                <FolderArchive size={14} className="text-emerald-600" />
                <span>Pilih Koleksi Tematik</span>
                <span className="text-rose-500">*</span>
              </label>

              <button
                type="button"
                onClick={() => setShowAddFolder(true)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 hover:text-emerald-800 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-lg border border-emerald-200/70 transition cursor-pointer"
              >
                <Plus size={12} />
                Koleksi Baru
              </button>
            </div>

            <div className="relative">
              <select
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
                required
                disabled={foldersLoading}
                className={`w-full rounded-xl px-3.5 py-3 text-xs outline-none transition appearance-none cursor-pointer font-semibold border ${
                  hasFolder
                    ? 'bg-emerald-50/40 border-emerald-300 text-zinc-900 focus:bg-white focus:border-emerald-500'
                    : 'bg-[#FAFAFA] border-amber-300 text-zinc-900 focus:bg-white focus:border-emerald-500'
                }`}
              >
                <option value="">
                  {foldersLoading ? 'Memuat daftar koleksi...' : '-- Pilih Koleksi Tematik Terlebih Dahulu --'}
                </option>
                {folders.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
              <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-zinc-400">
                <ChevronDown size={15} />
              </div>
            </div>
            {!hasFolder && !foldersLoading && (
              <p className="text-[11px] text-amber-700 font-medium">
                Silakan pilih koleksi tematik untuk melanjutkan ke Tahun Terbit &amp; Judul Brosur.
              </p>
            )}
          </div>

          {/* STEP 2 & STEP 3: TAHUN TERBIT & JUDUL BROSUR */}
          <div className={`grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-zinc-100 transition-opacity ${
            !hasFolder ? 'opacity-60' : 'opacity-100'
          }`}>

            {/* STEP 2: TAHUN TERBIT */}
            <div className="md:col-span-4 space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold text-zinc-800">
                <span className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] font-extrabold ${
                  hasFolder && hasTahun ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                }`}>
                  2
                </span>
                <Calendar size={14} className="text-zinc-500" />
                <span>Tahun Terbit</span>
                <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={tahun}
                  onChange={handleTahunChange}
                  required
                  disabled={!hasFolder}
                  className="w-full bg-[#FAFAFA] border border-zinc-200/80 rounded-xl px-3.5 py-2.5 text-xs text-zinc-900 outline-none focus:bg-white focus:border-emerald-500 transition appearance-none cursor-pointer font-semibold disabled:cursor-not-allowed"
                >
                  <option value="" disabled>-- Pilih Tahun --</option>
                  {availableYears.map(y => (
                    <option key={y} value={y.toString()}>
                      Tahun {y}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none text-zinc-400">
                  <ChevronDown size={14} />
                </div>
              </div>
            </div>

            {/* STEP 3: JUDUL BROSUR */}
            <div className="md:col-span-8 space-y-2">
              <label className="flex items-center gap-2 text-xs font-bold text-zinc-800">
                <span className={`w-5 h-5 rounded-full inline-flex items-center justify-center text-[11px] font-extrabold ${
                  hasFolder && hasTahun && judul.trim() ? 'bg-emerald-600 text-white' : 'bg-zinc-200 text-zinc-600'
                }`}>
                  3
                </span>
                <Type size={14} className="text-zinc-500" />
                <span>Judul Brosur</span>
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                required
                disabled={!hasFolder}
                value={judul}
                onChange={handleJudulChange}
                placeholder={
                  hasFolder
                    ? `Contoh: ${selectedFolderName || 'Thaharah'} Ke-13 (Adab Bersuci)`
                    : 'Pilih Koleksi Tematik terlebih dahulu...'
                }
                className="w-full bg-[#FAFAFA] border border-zinc-200/80 rounded-xl px-3.5 py-2.5 text-xs text-zinc-900 outline-none focus:bg-white focus:border-emerald-500 transition font-semibold disabled:cursor-not-allowed"
              />
            </div>

          </div>
        </div>

        {/* Slug URL */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
              <LinkIcon size={13} className="text-zinc-400" />
              <span>Slug / Alamat URL Publik</span>
            </label>
            <span className="text-[11px] text-zinc-400">Otomatis mengikuti judul &amp; tahun</span>
          </div>
          <input
            type="text"
            required
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setIsSlugManuallyEdited(true);
            }}
            placeholder="contoh-judul-brosur-bersih"
            className="w-full bg-[#FAFAFA] border border-zinc-200/80 rounded-xl px-3.5 py-2.5 text-xs text-zinc-800 font-mono outline-none focus:bg-white focus:border-emerald-500 transition"
          />
          <p className="text-[11px] text-zinc-400">
            Format standar tautan: <code className="bg-zinc-100 px-1 py-0.5 rounded text-zinc-600">/bap/{buildCategorySlug(tahun) || 'kategori-tahun'}/{slug || 'slug'}</code>
          </p>
        </div>

        {/* Rich Text Editor Konten Brosur */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700">
              <Sparkles size={13} className="text-emerald-600" />
              <span>Isi Brosur (Rich Text Editor)</span>
            </label>
            <div className="flex items-center gap-1 text-[11px] text-emerald-600 font-medium">
              <CheckCircle2 size={12} />
              <span>Mendukung Teks Arab &amp; Visual Format</span>
            </div>
          </div>

          <RichTextEditor
            value={konten}
            onChange={(content) => setKonten(content)}
            placeholder="Tulis materi brosur, matan ayat hadits, dan terjemahan di sini..."
          />
        </div>

        {/* Checkbox Kirim Push Notifikasi ke Flutter */}
        <div className="flex items-start gap-3 p-4 bg-emerald-50/70 border border-emerald-100/90 rounded-2xl transition-all">
          <input
            type="checkbox"
            id="sendPushNotif"
            checked={sendPushNotif}
            onChange={(e) => setSendPushNotif(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer accent-emerald-600"
          />
          <label htmlFor="sendPushNotif" className="text-xs text-zinc-700 cursor-pointer select-none">
            <span className="font-bold text-emerald-950 flex items-center gap-1.5">
              <BellRing size={13} className="text-emerald-600" />
              Kirim Notifikasi Otomatis ke Aplikasi Jamaah (Flutter)
            </span>
            <span className="text-zinc-500 text-[11.5px] mt-0.5 block leading-relaxed">
              Otomatis kirim push notifikasi &quot;Brosur Baru&quot; ke smartphone jamaah. Notifikasi dapat diklik langsung membuka halaman detail brosur ini dan otomatis dinonaktifkan setelah dibaca.
            </span>
          </label>
        </div>

        {/* Bottom Action Button */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-zinc-100">
          <Link
            href="/admin/data-brosur"
            className="px-4 py-2.5 text-xs font-semibold text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100 rounded-xl transition"
          >
            Batal
          </Link>
          <button
            type="submit"
            disabled={loading || parsingLoading}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white rounded-xl text-xs font-semibold transition disabled:opacity-50 shadow-sm cursor-pointer"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
            <span>Simpan Brosur</span>
          </button>
        </div>

      </form>

      {/* Modal Tambah Koleksi Tematik Cepat */}
      {showAddFolder && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
          <form
            onSubmit={handleQuickAddFolder}
            className="bg-white rounded-2xl border border-zinc-200 shadow-xl w-full max-w-md overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-zinc-100 flex items-center justify-between bg-zinc-50/70">
              <h3 className="text-sm font-bold text-zinc-900">Tambah Koleksi Tematik Baru</h3>
              <button
                type="button"
                onClick={() => setShowAddFolder(false)}
                className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <label className="text-xs font-semibold text-zinc-700 block">Nama Koleksi *</label>
              <input
                type="text"
                required
                autoFocus
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Contoh: Thaharah, Shalat, Puasa Ramadhan"
                className="w-full px-3.5 py-2.5 text-xs border border-zinc-200 rounded-xl outline-none focus:border-emerald-500"
              />
            </div>
            <div className="px-5 py-3.5 border-t border-zinc-100 bg-zinc-50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddFolder(false)}
                className="px-3.5 py-2 text-xs font-semibold text-zinc-600 hover:bg-zinc-200/60 rounded-xl cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={savingFolder || !newFolderName.trim()}
                className="px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingFolder ? <Loader2 size={13} className="animate-spin" /> : <Plus size={13} />}
                Simpan Koleksi
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}

export default function AdminNewBrosurPage() {
  return (
    <Suspense fallback={
      <div className="p-12 text-center text-xs text-zinc-400 flex items-center justify-center gap-2">
        <Loader2 size={16} className="animate-spin text-emerald-600" />
        <span>Memuat formulir...</span>
      </div>
    }>
      <CreateBrosurForm />
    </Suspense>
  );
}
