# Analisis Kitab Kutubus Sittah di Brosur: Penomoran, Pentahqiq, & Penerbit/Cetakan

Dokumen ini memetakan data aktual **Kutubus Sittah** (6 kitab hadits induk) yang tersimpan pada tabel `hadist_brosur` di database Supabase, beserta identifikasi sistem penomoran (*tarqim*), pentahqiq, dan cetakan/penerbit yang sesuai dengan pola jilid (`juz`), halaman (`halaman`), dan nomor hadits (`no_hadist`) pada naskah Brosur Ahad Pagi MTA.

---

## 1. Ringkasan Data Aktual Kutubus Sittah di Database (`hadist_brosur`)

| Kitab | Total Dalil | Punya `no_hadist` | Punya `juz` & `halaman` | Pola Dominan di Brosur |
| :--- | :---: | :---: | :---: | :--- |
| **Shahih Bukhari** | **3.708** | 92 | 2.680 | Dominan **Juz & Halaman** (hingga Juz 12+) |
| **Shahih Muslim** | **4.557** | 1.713 | 3.903 | **Juz & Halaman** (*continuous page*) + **No. Hadits** |
| **Sunan Abu Dawud** | **1.328** | 837 | 974 | **4 Juz** + **No. Hadits** (s.d. 5.271) |
| **Sunan At-Tirmidzi** | **1.731** | 1.138 | 1.278 | **5 Juz** + **No. Hadits** (s.d. 5.652) |
| **Sunan An-Nasa'i** | **361** | 6 | 271 | Dominan **Juz & Halaman** |
| **Sunan Ibnu Majah** | **715** | 528 | 617 | **2 Juz** + **No. Hadits** (s.d. 4.341+) |

---

## 2. Identifikasi Penomoran, Pentahqiq, & Penerbit per Kitab

### 1. Shahih Al-Bukhari (*Al-Jami' Ash-Shahih*)
- **Data di DB**: `3.708` dalil (`2.680` mencantumkan `juz/halaman`, `92` mencantumkan `no_hadist`).
- **Contoh di DB**: `juz: 2, hal: 253`, `juz: 12, hal: 340` (`no: 13615` / `5433`).
- **Sistem Penomoran & Cetakan yang Sesuai**:
  - Rujukan **Juz & Halaman hingga Juz 12+** merujuk pada kitab syarah ***Fathul Baari bi Syarh Shahih Al-Bukhari*** (karya Al-Hafizh Ibnu Hajar Al-'Asqalani) atau cetakan *Shahih Bukhari* multi-juz klasik (8–9 juz dalam 4–13 jilid).
  - Nomor hadits `5433` mengikuti ***Tarqim* Muhammad Fu'ad Abdul Baqi / Al-Alamiyah** (rentang 1–7.563 hadits).
  - **Penerbit / Cetakan Umum**:
    - *Fathul Baari*: **Darul Fikr (Beirut)** / **Darul Ma'rifah (Beirut)** / **Al-Maktabah As-Salafiyah (Kairo, tahqiq Muhibbuddin Al-Khatib & M. Fu'ad Abdul Baqi)**.
    - *Matan Shahih Bukhari*: **Darul Fikr** / **Daar Ihya'ut Turats Al-'Arabi (Beirut)** / **Daar Thauq An-Najah**.

---

### 2. Shahih Muslim (*Al-Jami' Ash-Shahih*)
- **Data di DB**: `4.557` dalil (`3.903` mencantumkan `juz/halaman`, `1.713` mencantumkan `no_hadist`).
- **Contoh di DB**: `no_hadist: 164, juz: 2, halaman: 807`.
- **Sistem Penomoran & Cetakan yang Sesuai**:
  - Ciri khas **`juz: 2, halaman: 807`** (penomoran halaman bersambung *continuous pagination* antar juz) dan **nomor hadits `164`** sangat identik dengan **Shahih Muslim tahqiq Muhammad Fu'ad Abdul Baqi** (cetakan 5 jilid: 4 jilid matan + 1 jilid indeks).
  - **Pentahqiq / Penomoran**: **Muhammad Fu'ad Abdul Baqi** (rentang hadits 1–3.033 / dengan nomor cabang hingga ~7.563 pada edisi Al-Alamiyah).
  - **Penerbit / Cetakan Umum**:
    - **Daar Ihya' Al-Kutub Al-'Arabiyah ('Isa Al-Babi Al-Halabi, Kairo)** — cetakan standar pertama tahqiq Abdul Baqi.
    - **Daar Ihya'ut Turats Al-'Arabi (Beirut)** & **Darul Kutub Al-'Ilmiyah (Beirut)**.

---

### 3. Sunan Abu Dawud
- **Data di DB**: `1.328` dalil (`974` mencantumkan `juz/halaman`, `837` mencantumkan `no_hadist`).
- **Contoh di DB**: `no: 2350, juz: 2, hal: 304`; `no: 5271, juz: 4, hal: 368`.
- **Sistem Penomoran & Cetakan yang Sesuai**:
  - Struktur **4 Juz (`juz 1–4`)** dengan penomoran hadits hingga **`5.271`** (total standar `5.274` hadits) cocok persis dengan edisi **tahqiq Muhammad Muhyiddin Abdul Hamid**.
  - **Pentahqiq / Penomoran**: **Muhammad Muhyiddin Abdul Hamid** (juga selaras dengan penomoran **Mausu'ah Al-Hadits Asy-Syarif / Al-Alamiyah**).
  - **Penerbit / Cetakan Umum**:
    - **Al-Maktabah Al-'Ashriyah (Shaida – Beirut)**
    - **Darul Fikr (Beirut)** / **Daar Ihya'ut Turats Al-'Arabi (Beirut)**

---

### 4. Sunan At-Tirmidzi (*Al-Jami' Al-Kabir*)
- **Data di DB**: `1.731` dalil (`1.278` mencantumkan `juz/halaman`, `1.138` mencantumkan `no_hadist`).
- **Contoh di DB**: `no: 800, juz: 2, hal: 148`; `no: 5101, juz: 4, hal: 246`; `no: 5652, juz: 5, hal: 230`.
- **Sistem Penomoran & Cetakan yang Sesuai**:
  - Struktur **5 Juz (`juz 1–5`)** merujuk pada cetakan **tahqiq Ahmad Muhammad Syakir, Muhammad Fu'ad Abdul Baqi, & Ibrahim 'Athwah 'Iwad** (5 jilid), atau **cetakan 5/6 jilid dengan syarah/tahqiq Al-Alamiyah / Darul Gharb Al-Islami**.
  - Catatan penomoran: edisi Ahmad Syakir/Halabi bernomor `1–3.956`, sedangkan angka `5.101`–`5.652` umum ditemukan pada cetakan yang memakai **penomoran bersambung kitab syarah (*Tuhfatul Ahwadzi*)** atau indeks edisi **Darul Fikr / Maktabah Syamilah**.
  - **Penerbit / Cetakan Umum**:
    - **Musthafa Al-Babi Al-Halabi (Kairo)** / **Darul Fikr (Beirut)** / **Daar Ihya'ut Turats Al-'Arabi (Beirut)**.

---

### 5. Sunan An-Nasa'i (*Al-Mujtaba / As-Sunan Ash-Shughra*)
- **Data di DB**: `361` dalil (`271` mencantumkan `juz/halaman`, hanya `6` mencantumkan `no_hadist`).
- **Contoh di DB**: `juz: 3, hal: 240`; `juz: 5, hal: 263, no: 2902`; `no: 5116`.
- **Sistem Penomoran & Cetakan yang Sesuai**:
  - Rujukan **Juz 1–8** (tanpa nomor hadits pada mayoritas brosur lama) merujuk pada ***Sunan An-Nasa'i bi Syarh Al-Hafizh Jalaluddin As-Suyuthi wa Hasyiyah Al-Imam As-Sindi*** (8 juz dalam 4–8 jilid).
  - Nomor hadits `2902` dan `5116` mengikuti **penomoran standar *Tarqim* Abdul Fattah Abu Ghuddah / Al-Alamiyah** (rentang `1–5.758` hadits).
  - **Penerbit / Cetakan Umum**:
    - **Darul Fikr (Beirut)** / **Darul Ma'rifah (Beirut)** / **Al-Maktabah At-Tijariyah Al-Kubra (Kairo)** (untuk edisi Suyuthi–Sindi).
    - **Maktab Al-Mathbu'at Al-Islamiyah (Halab)** / **Darul Basyair Al-Islamiyah** (untuk edisi tahqiq Abdul Fattah Abu Ghuddah).

---

### 6. Sunan Ibnu Majah
- **Data di DB**: `715` dalil (`617` mencantumkan `juz/halaman`, `528` mencantumkan `no_hadist`).
- **Contoh di DB**: `no: 1311, juz: 1, hal: 416`; `no: 3126`; `no: 5154, juz: 1, hal: 446`.
- **Sistem Penomoran & Cetakan yang Sesuai**:
  - Struktur **2 Juz (`juz 1–2`)** dengan nomor hadits `1311` di `juz 1, hal. 416` cocok dengan **Sunan Ibnu Majah tahqiq Muhammad Fu'ad Abdul Baqi** (2 jilid lengkap, rentang `1–4.341` hadits).
  - **Pentahqiq / Penomoran**: **Muhammad Fu'ad Abdul Baqi**.
  - **Penerbit / Cetakan Umum**:
    - **Daar Ihya' Al-Kutub Al-'Arabiyah ('Isa Al-Babi Al-Halabi, Kairo)**
    - **Darul Fikr (Beirut)** / **Daar Ihya'ut Turats Al-'Arabi (Beirut)**

---

## 3. Catatan Audit Data Penomoran di Database
1. **Dominasi Juz & Halaman di Brosur Lama**: Sebagian besar brosur (terutama periode 1990–2010-an) mencatat **Juz dan Halaman** dari kitab cetak fisik (cetakan **Darul Fikr / Daar Ihya'ut Turats / Halabi**), bukan nomor hadits tunggal — karena pada era tersebut kitab cetak lebih banyak menjadi rujukan utama tim penyusun brosur.
2. **Anomali Beberapa `no_hadist` Besar / Gabungan**:
   - Ditemukan beberapa entri bernomor >10.000 atau gabungan koma (contoh: `no_hadist: '22355'` di Muslim, `'13615'` di Bukhari, `'8280, 3123'` di Ibnu Majah) yang kemungkinan berasal dari gabungan dua hadits dalam satu blok teks atau kesalahan pembacaan nomor halaman sebagai nomor hadits saat ekstraksi.
   - Disarankan melakukan audit bertahap pada entri dengan `no_hadist_num > 8000` agar nomor hadits di database konsisten 100% dengan standar *tarqim* internasional (atau **Hadits 9 Imam / Lidwa** yang sudah tersedia di menu `/admin/hadist-9-imam`).
