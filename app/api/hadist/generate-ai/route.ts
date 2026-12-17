import { NextResponse, NextRequest } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { stripArabicHarakat } from '@/utils/searchHelper';
import { computeContentHash } from '@/utils/contentHash';
import { resolveOpenAiCompatibleTarget } from '@/utils/aiProvider';
import { invalidateHadistCaches } from '@/utils/hadistCache';

// Queue sederhana di memori proses agar update JSON hadist_extract_hashes dari worker paralel tidak saling menimpa
let extractHashWriteQueue: Promise<void> = Promise.resolve();

function enqueueHashUpdate(fn: () => Promise<void>): Promise<void> {
  const next = extractHashWriteQueue.then(fn, fn);
  extractHashWriteQueue = next.catch(() => {});
  return next;
}

const REASONING_MODELS_FOR_EXTRACT = new Set([
  'deepseek-v4-flash',
  'deepseek-v4-pro',
  'deepseek-r1',
  'deepseek-reasoner',
]);

function pickFastExtractionModel(provider: string, configuredModel: string): string {
  if (provider === 'sumopod') {
    const lower = (configuredModel || '').trim().toLowerCase();
    if (!lower || REASONING_MODELS_FOR_EXTRACT.has(lower)) {
      return 'deepseek-v4.1-flash:fast';
    }
  }
  return configuredModel;
}

/**
 * Mengubah HTML / teks mentah brosur menjadi daftar blok paragraf bernomor
 * dengan memisahkan batas Arab <-> Latin dan membuang boilerplate agar
 * DeepSeek cukup mengembalikan indeks blok (hemat ~85% output token & 100% verbatim).
 */
function segmentBrosurToBlocks(rawText: string): string[] {
  const cleaned = (rawText || '')
    .replace(/<style[\s\S]*?<\/style>/gi, '\n')
    .replace(/<script[\s\S]*?<\/script>/gi, '\n')
    .replace(/html\s*,\s*body\s*\{[^}]*\}/gi, '\n')
    .replace(/\/\*[^*]*\*\//g, ' ')
    .replace(/<(br|\/p|\/div|\/tr|\/li|\/h[1-6]|\/blockquote)[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\r\n?/g, '\n');

  const rawLines = cleaned
    .split('\n')
    .map(l => l.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean);

  // Filter boilerplate umum header/footer brosur MTA
  const boilerplatePatterns = [
    /^majlis tafsir al-?qur'?an\s*\(mta\)/i,
    /^jl\.\s*ronggowarsito/i,
    /^(website|web|email|telp|fax)\s*:/i,
    /^www\.mta\.or\.id/i,
    /^[-_=*]{3,}\s*(bersambung|selesai)?\s*[-_=*]*$/i,
    /^\d{1,3}$/,
  ];

  const blocks: string[] = [];

  for (const line of rawLines) {
    if (line.length < 2) continue;
    if (boilerplatePatterns.some(rx => rx.test(line))) continue;

    // Jika 1 baris mencampur blok Arab panjang (>= 20 char) dan teks Latin ("Artinya:..."), pecah jadi 2 blok
    const mixedSplit = line.split(/(?=\bArtinya\s*:)/i);
    for (const part of mixedSplit) {
      const p = part.trim();
      if (!p) continue;

      // Pecah juga jika ada teks Arab panjang di awal yang langsung diikuti teks Latin panjang
      const arabPrefixMatch = p.match(
        /^([\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF][\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF\s\d\.,\-\(\)"':;؛،؟﴾﴿«»\[\]]{18,}[\u0600-\u06FF\uFB50-\uFDFF\uFE70-\uFEFF])\s+([A-Za-z"'“‘(].{15,})$/
      );
      if (arabPrefixMatch) {
        blocks.push(arabPrefixMatch[1].trim());
        blocks.push(arabPrefixMatch[2].trim());
      } else {
        blocks.push(p);
      }
    }
  }

  return blocks;
}

/**
 * Cek cepat tanpa AI apakah brosur memiliki indikasi ayat Al-Qur'an atau Hadits.
 */
function hasDalilSignal(blocks: string[]): boolean {
  const joined = blocks.join('\n');
  if (/[\u0600-\u06FF]{6,}/.test(joined)) return true;
  if (/\b(qs\.?|q\.s\.?|hr\.?|hadits|hadist|artinya\s*:|rasulullah|nabi\s+saw|firman\s+allah|surat\s+\w+|surah\s+\w+)/i.test(joined)) {
    return true;
  }
  return false;
}

/**
 * Memecah array blok bernomor ke beberapa batch (tetap mempertahankan indeks global [B0]..[Bn])
 * dengan overlap 2 blok agar dalil di perbatasan tidak terputus.
 */
function buildBlockBatches(blocks: string[], maxChars = 11500, maxBlocks = 55): { startIdx: number; endIdx: number; text: string }[] {
  const batches: { startIdx: number; endIdx: number; text: string }[] = [];
  let start = 0;

  while (start < blocks.length) {
    let end = start;
    let charCount = 0;
    const lines: string[] = [];

    while (end < blocks.length && end - start < maxBlocks) {
      const formatted = `[${end}] ${blocks[end]}`;
      if (lines.length > 0 && charCount + formatted.length + 1 > maxChars) {
        break;
      }
      lines.push(formatted);
      charCount += formatted.length + 1;
      end++;
    }

    batches.push({ startIdx: start, endIdx: end - 1, text: lines.join('\n') });
    if (end >= blocks.length) break;
    // Overlap 2 blok agar pasangan Arab + Terjemahan di perbatasan tetap terbaca utuh
    start = Math.max(start + 1, end - 2);
  }

  return batches;
}

/**
 * Parser JSON yang toleran terhadap markdown fence, karakter kontrol ilegal,
 * indeks [B1] tak berpetik, trailing comma, objek kosong {}, maupun JSON terpotong.
 */
function parseDeepSeekItemsJson(rawContent: string): any[] | null {
  if (!rawContent || !rawContent.trim()) return [];

  const sanitizeJsonString = (str: string) =>
    str
      .replace(/```json/gi, '')
      .replace(/```/g, '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ' ')
      // Jika LLM menulis [B1, B2] tanpa tanda kutip, ubah ke integer [1, 2]
      .replace(/([\[,\s])B(\d+)(?=[\],\s])/gi, '$1$2')
      // Hapus trailing comma sebelum } atau ]
      .replace(/,\s*([}\]])/g, '$1')
      .trim();

  const extractArrayFromParsed = (parsed: any): any[] | null => {
    if (Array.isArray(parsed)) return parsed;
    if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.items)) return parsed.items;
      // Cari properti array pertama (misal "dalil", "data", "hadits", "results")
      for (const val of Object.values(parsed)) {
        if (Array.isArray(val)) return val;
      }
      // Objek JSON valid tanpa array (misal {} saat tidak ada dalil) -> anggap kosong
      return [];
    }
    return null;
  };

  const cleaned = sanitizeJsonString(rawContent);

  try {
    const direct = JSON.parse(cleaned);
    const arr = extractArrayFromParsed(direct);
    if (arr !== null) return arr;
  } catch {}

  const firstBrace = cleaned.indexOf('{');
  const lastBrace = cleaned.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    try {
      const parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      const arr = extractArrayFromParsed(parsed);
      if (arr !== null) return arr;
    } catch {}
  }

  // Pemulihan JSON terpotong: ambil seluruh objek {...} utuh dari array "items"
  const itemsKeyIdx = cleaned.indexOf('"items"');
  const arrayStart = itemsKeyIdx !== -1 ? cleaned.indexOf('[', itemsKeyIdx) : cleaned.indexOf('[');
  if (arrayStart !== -1) {
    const recovered: any[] = [];
    let depth = 0;
    let inString = false;
    let escaped = false;
    let objStart = -1;

    for (let i = arrayStart + 1; i < cleaned.length; i++) {
      const ch = cleaned[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{') {
        if (depth === 0) objStart = i;
        depth++;
      } else if (ch === '}') {
        depth--;
        if (depth === 0 && objStart !== -1) {
          try {
            recovered.push(JSON.parse(sanitizeJsonString(cleaned.slice(objStart, i + 1))));
          } catch {}
          objStart = -1;
        }
      }
    }
    if (recovered.length > 0) return recovered;
  }

  return null;
}

const EXTRA_KITAB_PATTERNS: Array<{ pattern: RegExp; canonical: string }> = [
  { pattern: /muttafaq\s*['’`]?alaih/i, canonical: "Muttafaq 'alaih" },
  { pattern: /maud[hl]u+['’`]?a*t/i, canonical: "Al-Maudhu'at" },
  { pattern: /la-?\s*a+li(ul)?\s*(al-?)?\s*mashnu/i, canonical: "Al-La'aliul Mashnu'ah" },
  { pattern: /nailul\s*aut?har/i, canonical: 'Nailul Authar' },
  { pattern: /fiqh(?:us|u)?\s*sunnah/i, canonical: 'Fiqhus Sunnah' },
  { pattern: /al-?\s*mughni/i, canonical: 'Al-Mughni' },
  { pattern: /durr?[ao]t(?:un|ul)?\s*na+sh?ih/i, canonical: 'Durratun Nashihin' },
  { pattern: /zubd(?:ah|atul)\s*(?:al-?)?wa['’`]?izh?in/i, canonical: 'Durratun Nashihin' },
  { pattern: /bulughul\s*maram/i, canonical: 'Bulughul Maram' },
  { pattern: /riyadh?(?:us|ul)\s*sh?alih/i, canonical: 'Riyadhus Shalihin' },
  { pattern: /subulus\s*salam/i, canonical: 'Subulus Salam' },
  { pattern: /fathul\s*bari/i, canonical: 'Fathul Bari' },
  { pattern: /syarah\s*muslim/i, canonical: 'Syarah Muslim' },
  { pattern: /tuhfatul\s*ahwadzi/i, canonical: 'Tuhfatul Ahwadzi' },
  { pattern: /aunul\s*ma['’`]?bud/i, canonical: "Aunul Ma'bud" },
  { pattern: /majma['’`]?uz\s*zawaid/i, canonical: "Majma'uz Zawaid" },
  { pattern: /kanzul\s*ummal/i, canonical: 'Kanzul Ummal' },
  { pattern: /jami['’`]?ush\s*sh?aghir/i, canonical: "Al-Jami'ush Shaghir" },
  { pattern: /silsilah\s*(?:al-?)?ahadits/i, canonical: 'Silsilah Ahadits' },
  { pattern: /misykat(?:ul)?\s*mashabih/i, canonical: 'Misykatul Mashabih' },
  { pattern: /targhib\s*(?:wa|wat)?\s*tarhib/i, canonical: 'At-Targhib wat-Tarhib' },
  { pattern: /ibnu\s*katsir/i, canonical: 'Tafsir Ibnu Katsir' },
  { pattern: /al-?\s*adzkar/i, canonical: 'Al-Adzkar' },
];

function matchCanonicalKitab(text: string): string | null {
  const s = (text || '').trim();
  if (!s) return null;
  const low = s.toLowerCase();

  if (low.includes('qur')) return "Al-Qur'an";
  if (low.includes('bukhari') || low.includes('buchori') || low.includes('bukhori')) return 'Bukhari';
  if (low.includes('muslim')) return 'Muslim';
  if (low.includes('tirmidzi') || low.includes('tirmidi') || low.includes('turmudzi')) return 'Tirmidzi';
  if (low.includes('abu dawud') || low.includes('abu daud') || low.includes('abudaud')) return 'Abu Dawud';
  if (low.includes('nasa')) return "An-Nasa'i";
  if (low.includes('ibnu majah') || low.includes('ibn majah') || low.includes('ibnumajah')) return 'Ibnu Majah';
  if (/\bahmad\b/i.test(low)) return 'Ahmad';
  if (low.includes('malik') || low.includes('muwaththa') || low.includes('muwatha')) return 'Malik';
  if (low.includes('darimi')) return 'Darimi';
  if (low.includes('baihaqi')) return 'Al-Baihaqi';
  if (low.includes('hakim') || low.includes('mustadrak')) return 'Al-Hakim';
  if (low.includes('thabrani') || low.includes('tabrani')) return 'Thabrani';
  if (low.includes('daraquthni') || low.includes('daruquthni')) return 'Daraquthni';
  if (low.includes('ibnu hibban') || low.includes('ibn hibban')) return 'Ibnu Hibban';
  if (low.includes('ibnu khuzaimah') || low.includes('ibn khuzaimah')) return 'Ibnu Khuzaimah';
  if (low.includes('baghawi')) return 'Al-Baghawi';
  if (low.includes('abu ya')) return "Abu Ya'la";
  if (low.includes('bazzar')) return 'Al-Bazzar';
  if (low.includes('abi syaibah')) return 'Ibnu Abi Syaibah';
  if (low.includes('abdurraz')) return 'Abdurrazzaq';
  if (low.includes('syafi')) return "Asy-Syafi'i";

  for (const entry of EXTRA_KITAB_PATTERNS) {
    if (entry.pattern.test(s)) return entry.canonical;
  }

  return null;
}

function extractFallbackKitabName(citation: string): string | null {
  let cleaned = (citation || '').trim();
  if (!cleaned) return null;

  // Ambil segmen pertama bila dipisah koma atau titik koma sebelum juz/hal
  cleaned = cleaned
    .replace(/^[\[\(]+|[\]\)]+$/g, '')
    .replace(/^(?:hadits\s+(?:palsu|dhaif|lemah|shahih|hasan)\s*,?\s*)/i, '')
    .replace(/^(?:disebut\s+dalam|terdapat\s+dalam|dalam|lihat|riwayat|hr\.?|imam|kitab)\s+/i, '')
    .replace(/\s*(?:,|\s)(?:juz|hal\.?|halaman|no\.?|nomor|oleh|cet\.?)\b.*$/i, '')
    .replace(/\s+\d+\s*[:\-]\s*\d+.*$/i, '')
    .replace(/^[\[\(]+|[\]\)]+$/g, '')
    .trim();

  if (
    !cleaned ||
    cleaned.length < 3 ||
    /^(?:\d+|no\.?\s*\d+|juz\s*\d+|hal\.?\s*\d+|tidak\s+dikenal|sumber\s+tidak\s+dikenal|anonim|-)$/i.test(cleaned)
  ) {
    return null;
  }

  // Pastikan ada huruf & bukan kalimat panjang narasi hadits
  if (!/[a-zA-Z]/.test(cleaned) || cleaned.split(/\s+/).length > 6) {
    return null;
  }

  return cleaned;
}

/**
 * Standarisasi penulisan nama kitab/rawi agar filter & pencarian selalu rapi.
 * Jika rawi_kitab kosong/tidak dikenal, coba tarik otomatis dari perawi_sumber atau sitasi di akhir terjemahan.
 */
function normalizeRawiKitab(
  raw: string | null | undefined,
  isQuran: boolean,
  perawiSumber?: string | null,
  terjemahan?: string | null
): string {
  if (isQuran) return "Al-Qur'an";
  const s = (raw || '').trim();
  const isUnknownRaw = !s || /^(sumber\s+)?tidak\s+dikenal$/i.test(s) || s === '-';

  if (!isUnknownRaw) {
    const matched = matchCanonicalKitab(s);
    if (matched) return matched;
    return s.replace(/^(HR\.?|Imam)\s+/i, '').trim() || 'Sumber Tidak Dikenal';
  }

  // Fallback 1: cek perawi_sumber (mis. "Al-Maudhu'at 1: 178", "Nailul Authar juz 5, hal. 142")
  const ps = (perawiSumber || '').trim();
  if (ps) {
    const matchedPs = matchCanonicalKitab(ps);
    if (matchedPs) return matchedPs;
    const extractedPs = extractFallbackKitabName(ps);
    if (extractedPs) return extractedPs;
  }

  // Fallback 2: cek sitasi [...] atau (...) di bagian akhir terjemahan
  const terjTail = (terjemahan || '').trim().slice(-180);
  if (terjTail) {
    const bracketMatches = terjTail.match(/[\[\(]([^\]\)]{3,120})[\]\)]/g);
    if (bracketMatches && bracketMatches.length > 0) {
      const lastBracket = bracketMatches[bracketMatches.length - 1];
      const matchedBr = matchCanonicalKitab(lastBracket);
      if (matchedBr) return matchedBr;
      const extractedBr = extractFallbackKitabName(lastBracket);
      if (extractedBr) return extractedBr;
    }
  }

  return 'Sumber Tidak Dikenal';
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      brosur_id,
      judul = '',
      teks_bersih = '',
      status_hadist = 'terverifikasi',
      auto_save = false,
      replace_existing = false,
      skip_if_unchanged = true,
    } = body;

    if (!brosur_id) {
      return NextResponse.json({ error: 'brosur_id wajib diisi.' }, { status: 400 });
    }

    const supabase = createAdminClient();

    // Ambil teks_bersih & konten HTML asli dari DB agar struktur paragraf terjaga penuh
    let sourceTextForHash = teks_bersih;
    let sourceForSegmentation = teks_bersih;
    let sourceJudul = judul;

    const { data: brosurRow } = await supabase
      .from('brosur')
      .select('judul, teks_bersih, konten')
      .eq('id', brosur_id)
      .maybeSingle();

    if (brosurRow) {
      sourceJudul = brosurRow.judul || sourceJudul;
      sourceTextForHash = brosurRow.teks_bersih || sourceTextForHash || '';
      // Prioritaskan konten HTML jika tersedia karena menyimpan batas paragraf <p>/<br> asli
      sourceForSegmentation = brosurRow.konten || brosurRow.teks_bersih || sourceForSegmentation || '';
    } else if (!sourceForSegmentation) {
      return NextResponse.json({ error: 'Data brosur tidak ditemukan.' }, { status: 404 });
    }

    const currentHash = computeContentHash(sourceTextForHash);

    // Cek apakah sudah pernah diekstrak dan isi brosur tidak berubah
    if (skip_if_unchanged) {
      const [{ data: hashRow }, { data: existingRows }] = await Promise.all([
        supabase.from('system_settings').select('value').eq('key', 'hadist_extract_hashes').maybeSingle(),
        supabase.from('hadist_brosur').select('*').eq('brosur_id', brosur_id),
      ]);

      let hashes: Record<string, string> = {};
      if (hashRow?.value) {
        try { hashes = JSON.parse(hashRow.value) || {}; } catch {}
      }

      const hasExisting = existingRows && existingRows.length > 0;
      const isUnchanged = hasExisting && (!hashes[brosur_id] || hashes[brosur_id] === currentHash);
      if (isUnchanged) {
        return NextResponse.json({
          success: true,
          skipped: true,
          reason: 'unchanged',
          items: existingRows,
          savedCount: existingRows.length,
        });
      }
    }

    // STEP 1: Segmentasi lokal ke blok bernomor [B0]..[Bn] (0 token)
    const blocks = segmentBrosurToBlocks(sourceForSegmentation);
    if (blocks.length === 0 || !hasDalilSignal(blocks)) {
      return NextResponse.json({
        success: true,
        items: [],
        savedCount: 0,
        message: 'Tidak ditemukan indikasi dalil Al-Qur\'an atau Hadits di brosur ini.',
      });
    }

    // Ambil konfigurasi AI + daftar tema kelompok_hadist aktif secara paralel
    const [{ data: settings }, { data: activeThemes }] = await Promise.all([
      supabase.from('app_settings').select('*').eq('id', 1).single(),
      supabase.from('kelompok_hadist').select('id, nama_kelompok').order('nama_kelompok', { ascending: true }),
    ]);

    const themeList = (activeThemes || []) as Array<{ id: string; nama_kelompok: string }>;
    const themeNamesForPrompt = themeList.map((t) => t.nama_kelompok).join(', ');

    const aiTarget = resolveOpenAiCompatibleTarget(
      settings,
      settings?.chat_model?.startsWith('sumopod:')
        ? settings.chat_model
        : 'deepseek-chat',
      'Pustaka MTA Generator'
    );

    if (!aiTarget) {
      return NextResponse.json(
        { error: 'Token SumoPod / DeepSeek / OpenRouter belum dikonfigurasi di Pengaturan AI (/dashboard/ai-settings).' },
        { status: 400 }
      );
    }

    // STEP 2: Prompt Block-Pointer Super Hemat Token (DeepSeek hanya kembalikan indeks integer + metadata)
    const systemPrompt = `Anda adalah ahli ekstraksi struktur dalil Islam (Al-Qur'an dan Hadits) dari naskah Brosur Ahad Pagi Majlis Tafsir Al-Qur'an (MTA).
Input berupa daftar blok teks bernomor [0], [1], [2], dst.

TUGAS: Identifikasi SEMUA kutipan Ayat Al-Qur'an dan Hadits secara berurutan.
JANGAN menyalin ulang teks Arab atau terjemahan! Cukup kembalikan ANGKA INDEKS BLOK (integer murni) dan metadata takhrij dalam JSON valid:
{
  "items": [
    {
      "tipe": "quran" | "hadist",
      "arab_idx": [1],
      "terjemah_idx": [2],
      "rawi_kitab": "Al-Qur'an (jika ayat) atau nama kitab/rujukan yang tertera di teks/sitasi: Bukhari, Muslim, Tirmidzi, Abu Dawud, An-Nasa'i, Ibnu Majah, Ahmad, Malik, Darimi, Al-Baihaqi, Al-Hakim, Thabrani, Nailul Authar, Al-Mughni, Fiqhus Sunnah, Al-Maudhu'at, Al-La'aliul Mashnu'ah, Durratun Nashihin, Bulughul Maram, Tafsir Ibnu Katsir, Muttafaq 'alaih, dll. HANYA isi 'Sumber Tidak Dikenal' jika benar-benar tidak ada nama kitab/perawi/rujukan sama sekali di teks",
      "nama_surat": "hanya jika tipe quran, misal: Al-Baqarah (tanpa awalan QS/Surat), kosongkan jika hadist",
      "no_ayat": "hanya jika tipe quran, misal: '183' atau '183-185', kosongkan jika hadist",
      "juz": "nomor juz jika tertera, kosongkan jika tidak ada",
      "halaman": "nomor halaman jika tertera, kosongkan jika tidak ada",
      "no_hadist": "nomor hadits (atau 'surah:ayat' jika Al-Qur'an, misal '2:183')",
      "rawi_teratas": "nama sahabat perawi pertama jika tertera di teks (misal: Abu Hurairah RA), kosongkan jika tidak ada",
      "perawi_sumber": "sitasi lengkap seperti di brosur, misal: 'QS. Al-Baqarah : 183' atau 'HR. Bukhari juz 1, hal. 80, no. 12'",
      "kelompok_nama": "${themeNamesForPrompt ? `pilih satu nama tema yang paling sesuai dari daftar: [${themeNamesForPrompt}]` : 'nama topik/tema singkat'}",
      "catatan": "ringkasan 1 kalimat singkat konteks dalil (opsional)"
    }
  ]
}

ATURAN KETAT:
1. arab_idx berisi array angka integer indeks blok teks Arab dalil (misal [1] atau [5, 6], boleh [] jika hanya terjemahan).
2. terjemah_idx berisi array angka integer indeks blok terjemahan dalil (boleh [] jika hanya Arab). HANYA masukkan blok terjemahan dalil, JANGAN masukkan blok keterangan/uraian/penjelasan ustadz!
3. Bedakan dengan teliti antara Ayat Al-Qur'an (tipe: "quran", wajib isi nama_surat & no_ayat) dan Hadits (tipe: "hadist").
4. JANGAN mengarang indeks di luar daftar blok. Jika tidak ada dalil sama sekali, kembalikan {"items": []}.
5. Jika di sitasi atau kurung [...] / (...) tertera nama kitab selain Kutubut Tis'ah (misalnya [Nailul Authar juz 5, hal. 142], [Al-Maudhu'at 1: 178], [Al-Mughni 3: 582], [Durratun Nashihin hal. 207]), WAJIB isi rawi_kitab dengan nama kitab tersebut, JANGAN isi "Sumber Tidak Dikenal".`;

    const batches = buildBlockBatches(blocks, 11500, 55);
    const endpoint = aiTarget.endpointUrl;
    const aiHeaders = aiTarget.headers;
    const modelName = pickFastExtractionModel(aiTarget.provider, aiTarget.model);

    const processBatch = async (
      batch: { startIdx: number; endIdx: number; text: string },
      bIdx: number
    ) => {
      const partLabel = batches.length > 1 ? ` (Bagian ${bIdx + 1}/${batches.length}, Blok ${batch.startIdx}-${batch.endIdx})` : '';
      const userPrompt = `Judul Brosur: ${sourceJudul}${partLabel}\n\nDaftar Blok Naskah:\n${batch.text}`;

      let parsedItems: any[] | null = null;
      let lastFinishReason = 'unknown';
      let batchPromptTokens = 0;
      let batchCompletionTokens = 0;

      for (let attempt = 1; attempt <= 2; attempt++) {
        const aiRes = await fetch(endpoint, {
          method: 'POST',
          headers: aiHeaders,
          body: JSON.stringify({
            model: modelName,
            temperature: 0,
            max_tokens: 4096,
            response_format: { type: 'json_object' },
            messages: [
              { role: 'system', content: systemPrompt },
              {
                role: 'user',
                content: attempt === 1
                  ? userPrompt
                  : `${userPrompt}\n\nPENTING: Kembalikan HANYA JSON murni valid {"items":[...]} dengan arab_idx dan terjemah_idx berupa angka integer murni.`,
              },
            ],
          }),
          signal: AbortSignal.timeout(35000),
        });

        if (!aiRes.ok) {
          const errBody = await aiRes.text();
          let upstreamMsg = '';
          try {
            const parsedErr = JSON.parse(errBody);
            upstreamMsg = parsedErr?.error?.message || parsedErr?.message || '';
          } catch {
            upstreamMsg = errBody.slice(0, 200);
          }
          console.error(`AI API Error (${aiTarget.provider} / ${modelName}):`, aiRes.status, errBody);
          throw {
            status: 502,
            message: `Gagal memanggil ${aiTarget.provider === 'sumopod' ? 'SumoPod AI' : 'DeepSeek API'} (HTTP ${aiRes.status}, model: ${modelName})${upstreamMsg ? `: ${upstreamMsg}` : '.'}`,
          };
        }

        const aiJson = await aiRes.json();
        batchPromptTokens += aiJson.usage?.prompt_tokens || 0;
        batchCompletionTokens += aiJson.usage?.completion_tokens || 0;

        const choice = aiJson.choices?.[0];
        lastFinishReason = choice?.finish_reason || 'unknown';
        const content = choice?.message?.content || '{"items":[]}';
        parsedItems = parseDeepSeekItemsJson(content);

        if (parsedItems !== null) break;
        console.warn(`DeepSeek JSON parse attempt ${attempt} failed (finish_reason: ${lastFinishReason}):`, content.slice(0, 500));
      }

      if (parsedItems === null) {
        throw {
          status: 500,
          message: `Respons DeepSeek tidak berformat JSON valid (finish_reason: ${lastFinishReason}).`,
        };
      }

      return { parsedItems, batchPromptTokens, batchCompletionTokens };
    };

    const settledBatches = await Promise.allSettled(
      batches.map((batch, bIdx) => processBatch(batch, bIdx))
    );

    const batchResults: Array<{ parsedItems: any[]; batchPromptTokens: number; batchCompletionTokens: number }> = [];
    const failedBatchErrors: string[] = [];
    let firstErrorStatus = 502;

    for (const s of settledBatches) {
      if (s.status === 'fulfilled') {
        batchResults.push(s.value);
      } else {
        const reason: any = s.reason;
        if (firstErrorStatus === 502 && reason?.status) firstErrorStatus = reason.status;
        failedBatchErrors.push(reason?.message || String(reason || 'Batch gagal'));
      }
    }

    if (batchResults.length === 0) {
      return NextResponse.json(
        { error: failedBatchErrors[0] || 'Gagal memproses batch ekstraksi AI.' },
        { status: firstErrorStatus }
      );
    }

    const rawList: any[] = [];
    let totalPromptTokens = 0;
    let totalCompletionTokens = 0;
    for (const r of batchResults) {
      rawList.push(...r.parsedItems);
      totalPromptTokens += r.batchPromptTokens;
      totalCompletionTokens += r.batchCompletionTokens;
    }

    // STEP 3: Reassembly verbatim dari blocks[idx] + normalisasi + deduplikasi
    const extractBlockText = (indices: any): string => {
      if (!Array.isArray(indices)) return '';
      const validNums = Array.from(
        new Set(
          indices
            .map((n: any) => (typeof n === 'number' ? n : parseInt(String(n).replace(/^B/i, ''), 10)))
            .filter((n: number) => Number.isInteger(n) && n >= 0 && n < blocks.length)
        )
      ).sort((a, b) => a - b);
      return validNums.map(i => blocks[i]).join('\n').trim();
    };

    const seenKeys = new Set<string>();
    const normalizedItems: any[] = [];

    for (let idx = 0; idx < rawList.length; idx++) {
      const it = rawList[idx];
      const arabFromBlocks = extractBlockText(it.arab_idx);
      const terjFromBlocks = extractBlockText(it.terjemah_idx);

      // Fallback aman jika model mengembalikan teks langsung
      const arab = (arabFromBlocks || it.kutipan_arab || '').trim();
      const rawTerjemah = (terjFromBlocks || it.terjemahan || '').trim();
      const terjemah = rawTerjemah.replace(/^Artinya\s*:\s*/i, '').trim();

      if (!arab && !terjemah) continue;

      const arabNorm = stripArabicHarakat(arab).replace(/\s+/g, '');
      const terjNorm = terjemah.toLowerCase().replace(/\s+/g, ' ').slice(0, 90);
      const dedupeKey = arabNorm ? `a:${arabNorm.slice(0, 90)}` : `t:${terjNorm}`;
      if (seenKeys.has(dedupeKey)) continue;
      seenKeys.add(dedupeKey);

      const isQuran =
        it.tipe === 'quran' ||
        (it.rawi_kitab || '').toLowerCase().includes('qur') ||
        (it.perawi_sumber || '').toLowerCase().startsWith('qs') ||
        Boolean((it.nama_surat || '').trim());

      const rawiKitab = normalizeRawiKitab(it.rawi_kitab, isQuran, it.perawi_sumber, terjemah);

      let parsedNamaSurat = (it.nama_surat || '').toString().trim() || null;
      let parsedNoAyat = (it.no_ayat || '').toString().trim() || null;
      if (isQuran && (!parsedNamaSurat || !parsedNoAyat) && it.perawi_sumber) {
        const qsMatch = String(it.perawi_sumber).match(/(?:QS\.?|Q\.?S\.?|Surat|Surah)\s*([^:(\d]+?)\s*[:]\s*(\d+(?:\s*[-–]\s*\d+)?)/i);
        if (qsMatch) {
          if (!parsedNamaSurat) parsedNamaSurat = qsMatch[1].trim();
          if (!parsedNoAyat) parsedNoAyat = qsMatch[2].replace(/\s+/g, '').trim();
        }
      }

      // Resolve kelompok_id dari output DeepSeek (kelompok_nama) atau pencocokan judul brosur + terjemahan
      let resolvedKelompokId: string | null = null;
      if (themeList.length > 0) {
        const aiTheme = (it.kelompok_nama || '').toString().trim().toLowerCase();
        if (aiTheme) {
          const exactTheme = themeList.find((t) => t.nama_kelompok.toLowerCase() === aiTheme);
          const partialTheme = exactTheme || themeList.find(
            (t) => t.nama_kelompok.toLowerCase().includes(aiTheme) || aiTheme.includes(t.nama_kelompok.toLowerCase())
          );
          if (partialTheme) resolvedKelompokId = partialTheme.id;
        }
        if (!resolvedKelompokId) {
          const hay = `${sourceJudul} ${it.catatan || ''} ${terjemah}`.toLowerCase();
          for (const t of themeList) {
            const kws = t.nama_kelompok.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length >= 4);
            if (kws.some((w) => hay.includes(w))) {
              resolvedKelompokId = t.id;
              break;
            }
          }
        }
      }

      normalizedItems.push({
        id: `deepseek_${Date.now()}_${normalizedItems.length}`,
        brosur_id,
        kelompok_id: resolvedKelompokId,
        sumber_jenis: isQuran ? 'quran' : 'hadist',
        nama_surat: isQuran ? parsedNamaSurat : null,
        no_ayat: isQuran ? parsedNoAyat : null,
        kutipan_arab: arab,
        kutipan_arab_gundul: arab ? stripArabicHarakat(arab) : '',
        terjemahan: terjemah ? terjemah.replace(/\$1/g, ':') : terjemah,
        rawi_kitab: rawiKitab,
        juz: (it.juz || '').toString().trim() || null,
        halaman: (it.halaman || '').toString().trim() || null,
        no_hadist: (it.no_hadist || '').toString().trim() || null,
        rawi_teratas: (it.rawi_teratas || '').toString().trim() || null,
        perawi_sumber: (it.perawi_sumber || '').toString().replace(/\$1/g, ':').trim() || null,
        catatan: (it.catatan || '').toString().replace(/\$1/g, ':').trim() || null,
        status_hadist: status_hadist || 'terverifikasi',
      });
    }

    let savedCount = 0;
    if (auto_save && normalizedItems.length > 0) {
      // Insert baru dulu, baru hapus ID lama setelah insert berhasil (mencegah data hilang jika error)
      let oldIdsToDelete: string[] = [];
      if (replace_existing) {
        const { data: existingRows } = await supabase
          .from('hadist_brosur')
          .select('id')
          .eq('brosur_id', brosur_id);
        oldIdsToDelete = (existingRows || []).map((r: any) => r.id).filter(Boolean);
      }

      const dbPayload = normalizedItems.map((it: any) => ({
        brosur_id: it.brosur_id,
        kelompok_id: it.kelompok_id || null,
        sumber_jenis: it.sumber_jenis || 'hadist',
        nama_surat: it.nama_surat || null,
        no_ayat: it.no_ayat || null,
        kutipan_arab: it.kutipan_arab || '-',
        kutipan_arab_gundul: it.kutipan_arab_gundul || null,
        terjemahan: it.terjemahan || null,
        rawi_kitab: it.rawi_kitab,
        juz: it.juz,
        halaman: it.halaman,
        no_hadist: it.no_hadist,
        rawi_teratas: it.rawi_teratas,
        perawi_sumber: it.perawi_sumber,
        catatan: it.catatan,
        status_hadist: it.status_hadist,
      }));

      const { data: inserted, error: insertErr } = await supabase
        .from('hadist_brosur')
        .insert(dbPayload)
        .select('id');

      if (insertErr) {
        console.error('Error saving DeepSeek items to DB:', insertErr);
        return NextResponse.json({ error: `Gagal menyimpan ke database: ${insertErr.message}` }, { status: 500 });
      }
      savedCount = inserted?.length || dbPayload.length;

      if (oldIdsToDelete.length > 0) {
        for (let i = 0; i < oldIdsToDelete.length; i += 200) {
          const chunk = oldIdsToDelete.slice(i, i + 200);
          await supabase.from('hadist_brosur').delete().in('id', chunk);
        }
      }

      invalidateHadistCaches();

      // Hanya tandai hash selesai penuh jika tidak ada batch yang gagal
      if (failedBatchErrors.length === 0) {
        try {
          await enqueueHashUpdate(async () => {
            const { data: existingHashRow } = await supabase
              .from('system_settings')
              .select('value')
              .eq('key', 'hadist_extract_hashes')
              .maybeSingle();
            let hashes: Record<string, string> = {};
            if (existingHashRow?.value) {
              try { hashes = JSON.parse(existingHashRow.value) || {}; } catch {}
            }
            hashes[brosur_id] = currentHash;
            await supabase
              .from('system_settings')
              .upsert({ key: 'hadist_extract_hashes', value: JSON.stringify(hashes) }, { onConflict: 'key' });
          });
        } catch (hashErr) {
          console.warn('Warning updating extract hash:', hashErr);
        }
      }
    }

    return NextResponse.json({
      success: true,
      partial: failedBatchErrors.length > 0,
      failed_batches: failedBatchErrors.length,
      partial_error: failedBatchErrors[0] || null,
      mode: 'block-pointer',
      provider:
        aiTarget.provider === 'sumopod'
          ? 'sumopod-ai'
          : aiTarget.provider === 'deepseek'
            ? 'deepseek-official'
            : 'openrouter-deepseek',
      model: modelName,
      blocks_count: blocks.length,
      batches_count: batches.length,
      token_usage: {
        prompt_tokens: totalPromptTokens,
        completion_tokens: totalCompletionTokens,
      },
      items: normalizedItems,
      savedCount,
      unknownCount: normalizedItems.filter((it: any) => it.rawi_kitab === 'Sumber Tidak Dikenal').length,
    });
  } catch (err: any) {
    console.error('Error POST /api/hadist/generate-ai:', err);
    return NextResponse.json({ error: err.message || 'Terjadi kesalahan internal.' }, { status: 500 });
  }
}
