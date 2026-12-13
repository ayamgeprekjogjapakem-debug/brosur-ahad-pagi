import fs from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';

const DEFAULT_MD_PATH = '/Users/rifqiwariyanto/Downloads/daftar_kajian_dan_analisis_kelengkapan_1996_2017.md';
const COVERED_YEARS = new Set(['1996', '1997', '1998', '1999', '2009', '2010', '2013', '2014', '2017']);

function loadEnvLocal(projectRoot) {
  const envPath = path.join(projectRoot, '.env.local');
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eqIdx = trimmed.indexOf('=');
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let val = trimmed.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function parseMdTitles(mdPath) {
  const raw = fs.readFileSync(mdPath, 'utf8');
  const map = new Map();
  const lines = raw.split(/\r?\n/);
  for (const line of lines) {
    const m = line.match(/^[-*]\s+`?(\d{8})`?\s+(.+)$/);
    if (!m) continue;
    const code = m[1];
    const cleanTitle = m[2].replace(/\s*\*\([^)]*\)\*\s*$/g, '').trim();
    if (cleanTitle) {
      map.set(code, `${code} ${cleanTitle}`);
    }
  }
  return map;
}

function extractDateCode(judul, slug) {
  const regex = /(?:19\d{2}|20\d{2})(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])/;
  const fromJudul = String(judul || '').match(regex);
  if (fromJudul) return fromJudul[0];
  const fromSlug = String(slug || '').match(regex);
  if (fromSlug) return fromSlug[0];
  return null;
}

async function fetchAllBrosurs(supabase) {
  const rows = [];
  let from = 0;
  const step = 1000;
  while (true) {
    const { data, error } = await supabase
      .from('brosur')
      .select('id, judul, slug, tahun')
      .order('id', { ascending: true })
      .range(from, from + step - 1);
    if (error) throw error;
    if (!data || data.length === 0) break;
    rows.push(...data);
    if (data.length < step) break;
    from += step;
  }
  return rows;
}

async function main() {
  const args = process.argv.slice(2);
  const applyMode = args.includes('--apply');
  const mdFlagIdx = args.indexOf('--md');
  const mdPath = mdFlagIdx !== -1 && args[mdFlagIdx + 1] ? args[mdFlagIdx + 1] : DEFAULT_MD_PATH;

  const projectRoot = process.cwd();
  loadEnvLocal(projectRoot);

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL atau SUPABASE_SERVICE_ROLE_KEY tidak ditemukan di .env.local');
  }

  const supabase = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const titleByDate = parseMdTitles(mdPath);
  const brosurs = await fetchAllBrosurs(supabase);

  const dateOccurrences = new Map();
  const updates = [];
  let alreadySynced = 0;
  const unmatchedCovered = [];

  for (const row of brosurs) {
    const code = extractDateCode(row.judul, row.slug);
    if (code) {
      dateOccurrences.set(code, (dateOccurrences.get(code) || 0) + 1);
    }

    if (code && titleByDate.has(code)) {
      const targetTitle = titleByDate.get(code);
      if ((row.judul || '').trim() === targetTitle) {
        alreadySynced++;
      } else {
        updates.push({
          id: row.id,
          tahun: row.tahun,
          code,
          oldTitle: row.judul || '',
          newTitle: targetTitle,
        });
      }
    } else if (COVERED_YEARS.has(String(row.tahun || '').trim())) {
      unmatchedCovered.push({ id: row.id, tahun: row.tahun, judul: row.judul, slug: row.slug });
    }
  }

  const duplicateDates = Array.from(dateOccurrences.entries()).filter(([, c]) => c > 1);

  console.log(`Mode: ${applyMode ? 'APPLY (UPDATE SUPABASE)' : 'DRY-RUN'}`);
  console.log(`Total entri di MD: ${titleByDate.size}`);
  console.log(`Total brosur di DB: ${brosurs.length}`);
  console.log(`Sudah sesuai: ${alreadySynced}`);
  console.log(`Perlu diperbarui: ${updates.length}`);
  console.log(`Duplikat kode tanggal di DB: ${duplicateDates.length}`);
  console.log(`Tahun tercakup (1996-2017) tanpa pasangan di MD: ${unmatchedCovered.length}`);

  if (updates.length > 0) {
    console.log('\nContoh perubahan (maks 15):');
    for (const u of updates.slice(0, 15)) {
      console.log(`  [${u.tahun}] "${u.oldTitle}" -> "${u.newTitle}"`);
    }
  }

  if (duplicateDates.length > 0) {
    console.log('\nContoh duplikat tanggal (maks 10):');
    for (const [d, c] of duplicateDates.slice(0, 10)) {
      console.log(`  ${d}: ${c} baris`);
    }
  }

  if (unmatchedCovered.length > 0) {
    console.log('\nContoh tahun tercakup tanpa pasangan di MD (maks 10):');
    for (const u of unmatchedCovered.slice(0, 10)) {
      console.log(`  [${u.tahun}] ${u.judul} (slug: ${u.slug})`);
    }
  }

  if (!applyMode) {
    console.log('\nDry-run selesai. Jalankan dengan --apply untuk menyimpan perubahan ke Supabase.');
    return;
  }

  if (updates.length === 0) {
    console.log('\nTidak ada baris yang perlu diperbarui.');
    return;
  }

  let successCount = 0;
  let errorCount = 0;
  const batchSize = 20;

  for (let i = 0; i < updates.length; i += batchSize) {
    const batch = updates.slice(i, i + batchSize);
    const results = await Promise.all(
      batch.map(async (u) => {
        const { error } = await supabase
          .from('brosur')
          .update({ judul: u.newTitle })
          .eq('id', u.id);
        return { id: u.id, error };
      })
    );
    for (const r of results) {
      if (r.error) {
        errorCount++;
        console.error(`Gagal update ${r.id}:`, r.error.message);
      } else {
        successCount++;
      }
    }
  }

  console.log(`\nUpdate Supabase selesai: ${successCount} berhasil, ${errorCount} gagal.`);
}

main().catch((err) => {
  console.error('Error:', err);
  process.exit(1);
});
