# Status Kesiapan Publish Update: Web (Next.js) & Mobile (Flutter)

Dokumen ini merangkum hasil pengecekan langsung (*typecheck*, *production build*, *lint*, *static analyzer*, *unit/widget test*, migrasi database, serta konfigurasi rilis) pada proyek **Next.js (`brosur-ahad-pagi`)** dan **Flutter (`pustaka`)**.

---

## Ringkasan Eksekutif

| Platform | Status Umum | Keterangan Singkat |
| :--- | :---: | :--- |
| **Next.js (`brosur-ahad-pagi`)** | **Siap Deploy (dengan catatan)** | `tsc --noEmit` & `npm run build` **lulus (0 error, 139 route)**. Perlu pastikan migrasi RLS RBAC sudah dijalankan di Supabase production, dan catat masih ada temuan `eslint` lama. |
| **Flutter (`pustaka`)** | **Hampir Siap — Perlu Finalisasi Rilis** | Tidak ada error kompilasi pada `flutter analyze`, fitur offline search & tampilan Arab/terjemahan baru sudah terpasang. **Masih perlu**: menaikkan `versionCode` jika sudah pernah publish `+24`, uji perangkat/emulator nyata, build `.aab`/`.apk` release, serta membenahi `test/widget_test.dart` yang gagal. |

---

## 1. Audit Aplikasi Web — Next.js (`brosur-ahad-pagi`)

### A. Hasil Pemeriksaan Teknis

| Pemeriksaan | Hasil | Detail Hasil Eksekusi |
| :--- | :---: | :--- |
| `npx tsc --noEmit` | **LULUS (0 error)** | Seluruh file TypeScript & tipe route Next.js tervalidasi tanpa error. |
| `npm run build` | **LULUS (Exit 0)** | Next.js `16.2.10` (Turbopack) berhasil mengompilasi & menghasilkan **139 route** (`○` Static, `ƒ` Dynamic, dan `ƒ Proxy (Middleware)`). *Catatan: butuh koneksi internet saat build untuk mengunduh Google Fonts (`Amiri`, `Inter`, `Noto Naskh Arabic`).* |
| `npm run lint` (`eslint`) | **ADA TEMUAN LAMA (Exit 1)** | Total **1.180 problem** (**777 error, 403 warning**) dari kode lama/utilitas, antara lain `@typescript-eslint/no-explicit-any`, `react/no-unescaped-entities`, `@typescript-eslint/no-require-imports` (pada skrip JS root seperti `check-chm.js`, `parse_chm.js`, `scripts/upload_brosur.js`), serta `react-hooks/set-state-in-effect` di `app/SettingsContext.tsx`. |
| Konfigurasi `.env.local` | **Lengkap** | Kunci utama tersedia: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `OPENROUTER_API_KEY`, `NEXT_PUBLIC_GEMINI_API_KEY`, `NEXT_PUBLIC_HADITHAPI_KEY`. |
| Git Working Tree | **Bersih** | `git status -s` bersih pada commit `944913c` (branch `main`). |

### B. Yang Harus Dicek Sebelum Publish Next.js
1. **Jalankan Migrasi Supabase Terbaru**
   - Pastikan seluruh file di `supabase/migrations/` — terutama **`20261128000006_rbac_rls_policies.sql`** — sudah diterapkan (*applied*) di database Supabase production agar pemisahan role **`admin` → `/admin`** dan **`superadmin` → `/dashboard`** serta policy RLS berjalan sesuai rencana.
2. **Environment & Node.js di Server Production (`ulilalbab.fun`)**
   - Pastikan seluruh environment variable di `.env.local` (termasuk key AI/DeepSeek/OpenRouter jika dipakai generator & search AI) sudah terpasang di server/platform deploy.
   - Log build `@supabase/supabase-js` menampilkan peringatan bahwa **Node.js 20 ke bawah akan deprecated**; disarankan menggunakan **Node.js 22+** di server production.
3. **Peringatan Sekunder Build**
   - `next build` mendeteksi lockfile ganda (`/Users/rifqiwariyanto/package-lock.json` selain `package-lock.json` proyek). Aman saat deploy terisolasi, namun rapi bila dibersihkan di lingkungan lokal.
   - Jika deploy menggunakan CI/CD yang otomatis menjalankan `npm run lint` sebelum `npm run build`, pipeline akan gagal sampai error eslint tersebut dirapikan atau aturan lint disesuaikan.

---

## 2. Audit Aplikasi Mobile — Flutter (`pustaka`)

### A. Hasil Pemeriksaan Teknis

| Pemeriksaan | Hasil | Detail Hasil Eksekusi |
| :--- | :---: | :--- |
| `flutter analyze` (file terbaru) | **LULUS (0 issues)** | File yang baru diperbarui (`search_helper.dart`, `database_helper.dart`, `home_screen_v2.dart`, `hadits_search_results_screen.dart`, `detail_hadits_screen_v2.dart`, `hadits_card.dart`, `global_search_list_item.dart`, `update_brosur_tabs.dart`) bebas error/warning. |
| `flutter analyze` (seluruh proyek) | **0 Error, 58 Info/Warning** | Tidak ada compile error (`error •`), namun masih ada **58 warning/info** (seperti `deprecated_member_use` untuk `anonKey`, `withOpacity`, `RadioGroup`; `unused_import`/`unused_element` di `lib/screens/` lama; serta `depend_on_referenced_packages` & `avoid_print` pada 5 file skrip root `test_*.dart`). |
| `flutter test` | **5 Lulus, 1 Gagal** | **Lulus (5/5):** seluruh unit test pencarian fuzzy, sinonim transliterasi, dan highlight di `test/search_fuzzy_and_highlight_test.dart`.<br>**Gagal (1/1):** `test/widget_test.dart` (*Counter increments smoke test* bawaan template Flutter masih mencari teks `'0'` dan terkena `HiveError: Box not found` saat membangun `MyApp`). |
| Konfigurasi Signing & Release Android | **Tersedia** | `android/app/build.gradle.kts` sudah mengarah ke `applicationId = "id.mta.pustaka"`, `android/key.properties` dan `android/app/google-services.json` tersedia. |
| Endpoint Production | **Sesuai Production** | `HadistApiService.baseUrl` mengarah ke `https://www.ulilalbab.fun/api` dan `Supabase.initialize` ke `https://supabase.brosurmta.my.id`. |
| Versi Aplikasi (`pubspec.yaml`) | **Perlu Cek Bump Versi** | Saat ini tertulis **`version: 2.0.4+24`**. |

### B. Temuan Penting Sebelum Publish Update Flutter (Play Store / APK)
1. **Wajib Naikkan `versionCode` (dan `versionName`) untuk Update Baru**
   - Jika build `+24` (`2.0.4+24`) sudah pernah diunggah ke Google Play Store, Play Console akan menolak file dengan `versionCode` yang sama. Ubah `pubspec.yaml` misalnya menjadi `2.0.5+25` (atau `2.0.4+25`) dan perbarui `RELEASE_NOTES_PLAYSTORE.txt`.
2. **Belum Di-build Release (`.aab` / `.apk`) & Belum Uji Perangkat Nyata**
   - Build binary release (`flutter build appbundle --release` / `flutter build apk --release`) belum dijalankan pada audit ini.
   - Uji visual dan kecepatan pencarian offline (`< 0,2 detik` dengan SQLite FTS5 v2 + `Offline-First`), perbaikan teks Arab agar tidak bertumpuk per kata, serta tampilan baru `DetailHaditsScreenV2` wajib diuji langsung di HP/emulator Android setelah sinkronisasi data offline.
3. **Perbaikan Widget Test & Kebersihan File Sementara**
   - `test/widget_test.dart` masih menggunakan template counter lama dan gagal saat dijalankan; sebaiknya diperbarui/dihapus agar `flutter test` hijau 100%.
   - Terdapat banyak perubahan belum di-commit serta file/skrip sementara di folder `pustaka` (seperti `test_api.dart`, `test_k.dart`, `test_query.dart`, `test_query2.dart`, `test_quran.dart`, `md/Untitled-1`, `md/video.zip`, `"assets/images/Desain tanpa judul (1).png"`). Bersihkan file yang tidak diperlukan sebelum membuat commit rilis dan memastikan asset bloat APK/AAB tetap minimal.
4. **Catatan SSL Self-Hosted (`MyHttpOverrides`)**
   - `lib/main.dart` masih menggunakan `MyHttpOverrides` (`badCertificateCallback`) untuk domain `supabase.brosurmta.my.id` / `brosurmta`. Pastikan hal ini memang masih diperlukan oleh konfigurasi SSL server Anda (dan tetap lolos kebijakan keamanan Google Play).

---

## 3. Urutan Langkah Disarankan Sebelum Publish

1. **Deploy Web (Next.js) Terlebih Dahulu:**
   - [ ] Terapkan migrasi SQL `supabase/migrations/20261128000006_rbac_rls_policies.sql` di Supabase production.
   - [ ] Deploy `brosur-ahad-pagi` ke production (`https://www.ulilalbab.fun`) dan uji login role `admin` vs `superadmin`, pencarian publik, `/admin/hadist` (pagination & filter), serta endpoint `/api/hadist/items`.
2. **Finalisasi & Build Mobile (Flutter):**
   - [ ] Bersihkan file debug sementara (`test_*.dart`, `md/video.zip` jika tidak dipakai) dan perbaiki `test/widget_test.dart`.
   - [ ] Naikkan versi di `pubspec.yaml` (mis. `2.0.5+25`) dan sinkronkan catatan rilis.
   - [ ] Uji langsung di HP/emulator: lakukan sinkronisasi offline, cek pencarian `< 0,2 dtk`, cek tampilan teks Arab & terjemahan di hasil pencarian serta detail hadits.
   - [ ] Jalankan build rilis:
     ```bash
     cd /Users/rifqiwariyanto/Documents/GitHub/FLUTTER/pustaka
     flutter clean && flutter pub get
     flutter build appbundle --release
     ```
   - [ ] Uji APK/AAB release hasil build sebelum upload ke Play Store / distribusi ke pengguna.
