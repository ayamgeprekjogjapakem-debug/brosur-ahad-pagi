# Analisis Perbedaan Tampilan Ayat: Pustaka Publik (`/bap`) vs Dashboard Admin

## Pertanyaan
> Mengapa kata/ayat Arab pada halaman publik **Pustaka** (`/bap/2018/...`, contoh: **20180114 Ikhlash**) terlihat terpisah/terpotong di tengah kata (`لِلّٰ` di baris atas, `هِ` di baris bawah), sedangkan di **Dashboard Admin** terlihat utuh dan tidak terpotong? Apakah databasenya berbeda?

---

## Kesimpulan Utama
**Database TIDAK berbeda.** Halaman publik Pustaka dan Dashboard Admin membaca sumber data yang **100% identik** dari kolom `brosur.konten` pada tabel `brosur` di Supabase (diverifikasi langsung pada record `id: 20180114a_2007`, `judul: 20180114 Ikhlash`).

Perbedaan tampilan murni disebabkan oleh **aturan CSS `display: inline-block` pada halaman pembaca publik (`.reader-content`)** yang bertemu dengan struktur HTML pecahan dari Microsoft Word.

---

## Bukti Teknis dari Database (`brosur.konten`)

Pada baris `20180114a_2007`, HTML mentah yang tersimpan di `brosur.konten` berasal dari ekspor Microsoft Word yang memecah satu kata **`لِلّٰهِ`** menjadi **3 elemen `<span>` terpisah** (karena karakter *alif khanjariyah / dagger alif* `ٰ` diberi span sendiri):

```html
<span lang="AR-SA" style="font-size:22.0pt; font-family:'Traditional Arabic',serif">
  قُلْ اِنَّ صَلَاتِيْ وَنُسُكِيْ وَمَحْيَايَ وَمَمَاتِيْ لِلّ
</span><span lang="AR-SA" style="font-size:22.0pt; font-family:'Traditional Arabic',serif">
  ٰ
</span><span lang="AR-SA" style="font-size:22.0pt; font-family:'Traditional Arabic',serif">
  هِ رَبِّ الْعٰلَمِيْنَ(162) ...
</span>
```

---

## Mengapa di Admin Utuh, Sedangkan di Pustaka Terpotong?

| Aspek | Dashboard Admin (`RichTextEditor`) | Halaman Publik Pustaka (`/bap/[year]/[slug]`) |
|---|---|---|
| **Sumber Data** | `brosur.konten` | `brosur.konten` (sama persis) |
| **CSS pada `<span lang="AR-SA">`** | Default browser: **`display: inline`** | `app/globals.css` baris 43: **`display: inline-block`** |
| **Perilaku Rendering Kata** | Browser menggabungkan 3 `<span>` berurutan menjadi **1 kata Arab tersambung** (`لِلّٰهِ`) dan melakukan *word-wrap* per kata utuh. | Setiap `<span>` berubah menjadi kotak `inline-block` terpisah. Saat lebar baris penuh, browser memutus baris **di antara `<span>`**, sehingga `لِلّٰ` tertinggal di baris 1 dan `هِ` turun ke baris 2 dalam keadaan terputus. |

### Lokasi Kode Penyebab di Project Web
1. **`app/globals.css` (baris 33–45):**
   ```css
   .reader-content [lang="AR-SA" i],
   .reader-content [dir="rtl" i],
   ...
   .reader-content .arabic {
     font-family: var(--font-amiri), 'Amiri', serif !important;
     font-size: var(--arabic-font-size, 32px) !important;
     line-height: 2.5 !important;
     display: inline-block; /* <-- Penyebab potongan kata antar-span */
     direction: rtl;
   }
   ```
2. **`app/bap/[year]/[slug]/HighlightClient.tsx` (baris 54):**
   ```ts
   span.innerHTML = node.nodeValue.replace(
     arabicReplaceRegex,
     '<span class="arabic inline-block" dir="rtl">$1</span>'
   );
   ```
   Class `inline-block` pada `<span class="arabic inline-block">` juga membuat fragmen teks Arab tidak bisa membungkus baris secara natural sebagai teks `inline`.

---

## Rekomendasi Perbaikan

1. **Ubah CSS di `app/globals.css`:**
   - Hapus `display: inline-block;` pada selector `.reader-content [lang="AR-SA" i], ...` (biarkan default `display: inline;`), dan tambahkan `unicode-bidi: isolate;` bila diperlukan untuk isolasi arah RTL.
   - Dengan `display: inline`, browser (HarfBuzz/CoreText) akan menyatukan `لِلّ` + `ٰ` + `هِ` menjadi **`لِلّٰهِ`** yang utuh, bersambung, dan tidak pernah terpotong di tengah kata saat *line-wrapping*.
2. **Hapus `inline-block` di `HighlightClient.tsx` (baris 54):**
   - Ganti `<span class="arabic inline-block" dir="rtl">$1</span>` menjadi `<span class="arabic" dir="rtl">$1</span>`.
3. **(Opsional) Normalisasi HTML saat Simpan:**
   - Menggabungkan `<span>` Arab berurutan yang memiliki atribut/gaya identik saat proses *clean HTML* di editor admin, agar tidak hanya rapi di Web tetapi juga lebih bersih saat dirender di **Flutter** (`flutter_widget_from_html`).
