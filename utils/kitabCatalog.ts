export interface KitabMeta {
  id: string;
  nama: string;
  aliases: string[];
  title: string;
  desc: string;
  rank: number;
  isKutubutTisah: boolean;
  isQuran?: boolean;
}

export const KITAB_CATALOG: KitabMeta[] = [
  // Kategori #0 (Default Paling Atas): Al-Qur'anul Karim
  {
    id: 'al-quran',
    nama: "Al-Qur'an",
    aliases: ["al-qur'an", 'alquran', 'al quran', 'quran', "qur'an"],
    title: "Al-Qur'anul Karim (114 Surah)",
    desc: 'Sumber utama pertama seluruh dalil kajian brosur, lengkap 114 surah urut ayat dengan catatan brosur terkait.',
    rank: 0,
    isKutubutTisah: false,
    isQuran: true,
  },

  // Kutubut Tis'ah (Peringkat 1 - 9) — menggunakan nama kitab resmi
  { id: 'bukhari', nama: 'Shahih Bukhari', aliases: ['bukhari', 'bukhori', 'buchori', 'shahih bukhari'], title: 'Shahih Bukhari', desc: 'Kitab paling shahih setelah Al-Qur\'an.', rank: 1, isKutubutTisah: true },
  { id: 'muslim', nama: 'Shahih Muslim', aliases: ['muslim', 'shahih muslim'], title: 'Shahih Muslim', desc: 'Kitab shahih kedua terpercaya.', rank: 2, isKutubutTisah: true },
  { id: 'abu-daud', nama: 'Sunan Abu Dawud', aliases: ['abu daud', 'abu dawud', 'abu dawood', 'abudaud', 'sunan abu dawud'], title: 'Sunan Abu Dawud', desc: 'Fokus pada hadits-hadits ahkam (hukum).', rank: 3, isKutubutTisah: true },
  { id: 'tirmidzi', nama: 'Sunan At-Tirmidzi', aliases: ['tirmidzi', 'tirmidi', 'turmudzi', 'at-tirmidzi'], title: 'Sunan At-Tirmidzi', desc: 'Memiliki penilaian derajat hadits (Shahih, Hasan, Dhaif).', rank: 4, isKutubutTisah: true },
  { id: 'nasai', nama: "Sunan An-Nasa'i", aliases: ['nasai', "nasa'i", "an-nasa'i", 'an-nasai', "sunan an-nasa'i"], title: "Sunan An-Nasa'i", desc: 'Syarat periwayatan dan kritik perawi sangat ketat.', rank: 5, isKutubutTisah: true },
  { id: 'ibnu-majah', nama: 'Sunan Ibnu Majah', aliases: ['ibnu majah', 'ibn majah', 'ibnumajah', 'sunan ibnu majah'], title: 'Sunan Ibnu Majah', desc: 'Melengkapi Kutubus Sittah.', rank: 6, isKutubutTisah: true },
  { id: 'ahmad', nama: 'Musnad Ahmad', aliases: ['ahmad', 'musnad ahmad'], title: 'Musnad Ahmad', desc: 'Kumpulan hadits berdasarkan nama sahabat perawi.', rank: 7, isKutubutTisah: true },
  { id: 'malik', nama: "Al-Muwaththa' Imam Malik", aliases: ['malik', 'muwaththa', 'muwatha'], title: "Al-Muwaththa' Imam Malik", desc: 'Kitab hadits & fiqih tertua yang disusun sistematis.', rank: 8, isKutubutTisah: true },
  { id: 'darimi', nama: 'Sunan Ad-Darimi', aliases: ['darimi', 'ad-darimi', 'sunan ad-darimi'], title: 'Sunan Ad-Darimi', desc: 'Melengkapi jajaran Kutubut Tis\'ah.', rank: 9, isKutubutTisah: true },

  // Kitab-kitab Mu'tabarah lainnya
  { id: 'al-baihaqi', nama: 'As-Sunan Al-Kubra Al-Baihaqi', aliases: ['baihaqi', 'al-baihaqi'], title: 'As-Sunan Al-Kubra / Syu\'abul Iman', desc: 'Karya monumental Imam Al-Baihaqi dalam hadits ahkam & akhlak.', rank: 10, isKutubutTisah: false },
  { id: 'al-hakim', nama: 'Al-Mustadrak Al-Hakim', aliases: ['hakim', 'al-hakim', 'mustadrak'], title: 'Al-Mustadrak \'ala Ash-Shahihain', desc: 'Hadits-hadits yang memenuhi syarat Bukhari & Muslim.', rank: 11, isKutubutTisah: false },
  { id: 'thabrani', nama: "Al-Mu'jam Ath-Thabrani", aliases: ['thabrani', 'tabrani', 'ath-thabrani', 'al-thabrani'], title: 'Al-Mu\'jam Al-Kabir / Al-Awsath / Ash-Shaghir', desc: 'Ensiklopedia hadits karya Imam Ath-Thabrani.', rank: 12, isKutubutTisah: false },
  { id: 'ibnu-hibban', nama: 'Shahih Ibnu Hibban', aliases: ['ibnu hibban', 'ibn hibban'], title: 'Shahih Ibnu Hibban', desc: 'Koleksi hadits shahih yang disusun sistematis oleh Ibnu Hibban.', rank: 13, isKutubutTisah: false },
  { id: 'ibnu-khuzaimah', nama: 'Shahih Ibnu Khuzaimah', aliases: ['ibnu khuzaimah', 'ibn khuzaimah'], title: 'Shahih Ibnu Khuzaimah', desc: 'Kitab hadits shahih karya Imam Ibnu Khuzaimah.', rank: 14, isKutubutTisah: false },
  { id: 'daraquthni', nama: 'Sunan Ad-Daraquthni', aliases: ['daraquthni', 'daruquthni', 'ad-daraquthni'], title: 'Sunan Ad-Daraquthni', desc: 'Kumpulan hadits ahkam beserta catatan \'ilal hadits.', rank: 15, isKutubutTisah: false },
  { id: 'al-baghawi', nama: 'Syarhus Sunnah Al-Baghawi', aliases: ['baghawi', 'al-baghawi'], title: 'Syarhus Sunnah / Mashabihus Sunnah', desc: 'Kumpulan hadits pilihan karya Imam Al-Baghawi.', rank: 16, isKutubutTisah: false },
  { id: 'abu-yala', nama: "Musnad Abu Ya'la", aliases: ["abu ya'la", 'abu yala'], title: "Musnad Abu Ya'la", desc: 'Musnad hadits karya Imam Abu Ya\'la Al-Maushili.', rank: 17, isKutubutTisah: false },
  { id: 'al-bazzar', nama: 'Musnad Al-Bazzar', aliases: ['bazzar', 'al-bazzar'], title: 'Musnad Al-Bazzar', desc: 'Kumpulan hadits karya Imam Al-Bazzar.', rank: 18, isKutubutTisah: false },
  { id: 'ibnu-abi-syaibah', nama: 'Mushannaf Ibnu Abi Syaibah', aliases: ['ibnu abi syaibah', 'ibn abi syaibah'], title: 'Mushannaf Ibnu Abi Syaibah', desc: 'Kumpulan hadits marfu\' dan atsar sahabat/tabi\'in.', rank: 19, isKutubutTisah: false },
  { id: 'abdurrazzaq', nama: 'Mushannaf Abdurrazzaq', aliases: ['abdurrazzaq', 'abdur razzaq', 'abdurrazaq'], title: 'Mushannaf Abdurrazzaq', desc: 'Salah satu kitab mushannaf tertua.', rank: 20, isKutubutTisah: false },
  { id: 'syafii', nama: "Musnad Imam Asy-Syafi'i", aliases: ["syafi'i", 'syafii', "asy-syafi'i"], title: "Musnad Imam Asy-Syafi'i", desc: 'Kumpulan hadits yang menjadi landasan Imam Asy-Syafi\'i.', rank: 21, isKutubutTisah: false },
];

export function toKitabSlug(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/^(hr\.?|imam|kitab)\s+/i, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'lainnya';
}

export function resolveKitabFromRawi(
  rawiKitab: string | null | undefined,
  sumberJenis?: string | null,
  perawiSumber?: string | null,
  namaSurat?: string | null
): {
  slug: string;
  nama: string;
  title: string;
  desc: string;
  rank: number;
  isKutubutTisah: boolean;
  isQuran: boolean;
} {
  const raw = (rawiKitab || '').trim();
  const low = raw.toLowerCase();
  const sj = (sumberJenis || '').trim().toLowerCase();
  const ps = (perawiSumber || '').trim().toLowerCase();
  const ns = (namaSurat || '').trim();

  if (sj === 'quran' || ns.length > 0 || low.includes('qur') || /^q\.?s\.?\b/i.test(ps)) {
    const q = KITAB_CATALOG[0];
    return {
      slug: q.id,
      nama: q.nama,
      title: q.title,
      desc: q.desc,
      rank: 0,
      isKutubutTisah: false,
      isQuran: true,
    };
  }

  if (!raw || low === 'sumber tidak dikenal' || low === '-') {
    return {
      slug: 'tidak-dikenal',
      nama: 'Sumber Tidak Dikenal',
      title: 'Belum Teridentifikasi Kitabnya',
      desc: 'Riwayat hadits yang nama kitab/perawi mukharijnya belum tercatat.',
      rank: 9999,
      isKutubutTisah: false,
      isQuran: false,
    };
  }

  const matched = KITAB_CATALOG.find(k => k.aliases.some(a => low.includes(a)));
  if (matched) {
    return {
      slug: matched.id,
      nama: matched.nama,
      title: matched.title,
      desc: matched.desc,
      rank: matched.rank,
      isKutubutTisah: matched.isKutubutTisah,
      isQuran: Boolean(matched.isQuran),
    };
  }

  const cleanName = raw.replace(/^(hr\.?|imam)\s+/i, '').trim() || raw;
  return {
    slug: toKitabSlug(cleanName),
    nama: cleanName,
    title: `Riwayat ${cleanName}`,
    desc: `Koleksi hadits yang dinisbatkan kepada ${cleanName}.`,
    rank: 500,
    isKutubutTisah: false,
    isQuran: false,
  };
}

export function parsePositiveIntSafe(val: any): number | null {
  if (val === null || val === undefined) return null;
  const m = String(val).match(/(\d+)/);
  if (!m?.[1]) return null;
  const num = parseInt(m[1], 10);
  return !isNaN(num) && num > 0 && num <= 2000000000 ? num : null;
}

export function extractTakhrijNumbers(item: any): { juz: number | null; hal: number | null; no: number | null } {
  let juz = typeof item.juz_num === 'number' ? item.juz_num : parsePositiveIntSafe(item.juz);
  let hal = typeof item.halaman_num === 'number' ? item.halaman_num : parsePositiveIntSafe(item.halaman);
  let no = typeof item.no_hadist_num === 'number' ? item.no_hadist_num : parsePositiveIntSafe(item.no_hadist);

  const sourceStr = `${item.perawi_sumber || ''} ${item.catatan || ''} ${item.terjemahan || ''}`;

  if (juz === null) {
    const jm = sourceStr.match(/(?:juz|jilid)\s*[:.=]?\s*(\d+)/i);
    if (jm?.[1]) juz = parsePositiveIntSafe(jm[1]);
  }
  if (hal === null) {
    const hm = sourceStr.match(/(?:hal|hlm|halaman)\.?\s*[:.=]?\s*(\d+)/i);
    if (hm?.[1]) hal = parsePositiveIntSafe(hm[1]);
  }
  if (no === null) {
    const nm = sourceStr.match(/(?:no|nomor|#)\.?\s*[:=]?\s*(\d+)/i);
    if (nm?.[1]) no = parsePositiveIntSafe(nm[1]);
  }

  return { juz, hal, no };
}

export function normalizeSurahLookupName(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/^(qs\.?|q\.?s\.?|surat|surah)\s*/i, '')
    .replace(/[^a-z]/g, '');
}

export function extractQuranReference(
  item: any,
  surahList?: Array<{ id: number; nama_latin: string }>
): { surahId: number | null; ayatStart: number | null; ayatEnd: number | null } {
  let surahId: number | null =
    typeof item.quran_surah_id === 'number' && item.quran_surah_id >= 1 && item.quran_surah_id <= 114
      ? item.quran_surah_id
      : null;
  let ayatStart: number | null =
    typeof item.quran_ayat_mulai === 'number' && item.quran_ayat_mulai >= 1
      ? item.quran_ayat_mulai
      : null;
  let ayatEnd: number | null =
    typeof item.quran_ayat_selesai === 'number' && item.quran_ayat_selesai >= 1
      ? item.quran_ayat_selesai
      : null;

  if (surahId && ayatStart) {
    return { surahId, ayatStart, ayatEnd: ayatEnd || ayatStart };
  }

  const combined = `${item.no_ayat || ''} ${item.no_hadist || ''} ${item.perawi_sumber || ''} ${item.nama_surat || ''}`;
  const colonMatch = combined.match(/(\d{1,3})\s*:\s*(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?/);
  if (colonMatch) {
    const s = parseInt(colonMatch[1], 10);
    const a1 = parseInt(colonMatch[2], 10);
    const a2 = colonMatch[3] ? parseInt(colonMatch[3], 10) : a1;
    if (s >= 1 && s <= 114) surahId ??= s;
    if (a1 >= 1) ayatStart ??= a1;
    if (a2 >= 1) ayatEnd ??= Math.max(a1, a2);
  }

  if (ayatStart === null) {
    const numStr = String(item.no_ayat || item.no_hadist || '');
    const rangeMatch = numStr.match(/(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?/);
    if (rangeMatch) {
      ayatStart = parseInt(rangeMatch[1], 10);
      ayatEnd = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : ayatStart;
    }
  }

  if (surahId === null && surahList && surahList.length > 0) {
    const hay = normalizeSurahLookupName(`${item.nama_surat || ''} ${item.perawi_sumber || ''}`);
    if (hay) {
      let bestLen = 0;
      let bestId: number | null = null;
      for (const s of surahList) {
        const key = normalizeSurahLookupName(s.nama_latin);
        if (key.length >= 3 && hay.includes(key) && key.length > bestLen) {
          bestLen = key.length;
          bestId = s.id;
        }
      }
      if (bestId !== null) surahId = bestId;
    }
  }

  return {
    surahId,
    ayatStart,
    ayatEnd: ayatStart !== null ? Math.max(ayatStart, ayatEnd ?? ayatStart) : null,
  };
}
