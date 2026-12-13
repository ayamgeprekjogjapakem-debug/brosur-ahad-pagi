# Rencana Perbaikan Klik Push Notifikasi & Optimasi Efisiensi Flutter (`pustaka`)

Dokumen ini berisi daftar tindakan yang harus dilakukan untuk memperbaiki **push notifikasi di notif bar device yang tidak membuka halaman notifikasi saat diklik**, sekaligus merapikan bagian-bagian yang **kurang efektif** di proyek Flutter `pustaka`.

---

## Bagian 1 — Prioritas Utama: Perbaikan Klik Push Notifikasi Notif Bar

### Akar Masalah yang Ditemukan
1. `_handleNotificationRoute` di `lib/services/notification_service.dart` belum menangani `screen == 'notification'` / `'notifikasi'` / `'notifications'` (bahkan `showTestNotification()` mengirim `{'screen': 'notification'}` yang akhirnya jatuh ke `else`).
2. Saat aplikasi dalam kondisi **terminated (ditutup)** lalu notifikasi diklik:
   - `getInitialMessage()` memanggil `navigatorKey.currentState?.push(...)` terlalu awal, lalu **tertimpa** oleh `Navigator.of(context).pushReplacement(...)` dari `SplashScreen` (`lib/screens/splash_screen.dart`) menuju `HomeScreenV2`.
   - `_localNotifications.getNotificationAppLaunchDetails()` belum pernah dipanggil, sehingga tap pada *local notification* saat app tertutup tidak terdeteksi.
3. Pada `onMessageOpenedApp` & `getInitialMessage`, hanya `message.data` yang diteruskan tanpa fallback `message.notification?.title` / `body`.
4. `PengumumanService.getPengumumanBySlug(...)` di `_handleNotificationRoute` tidak memiliki `.catchError(...)`, sehingga jika jaringan gagal, navigasi berhenti tanpa fallback.

### Tindakan yang Harus Dilakukan
1. **Tambahkan Pending Notification Route (`NotificationService`)**:
   - Simpan payload notifikasi ke variabel statis `_pendingRouteData` jika dipicu saat app masih di `SplashScreen` (cold start via `getInitialMessage()` atau `getNotificationAppLaunchDetails()`).
   - Sediakan method `NotificationService.consumePendingRoute(GlobalKey<NavigatorState> navigatorKey)` yang dipanggil setelah `HomeScreenV2` tampil (di `HomeScreenV2.initState` via `addPostFrameCallback`).
2. **Daftarkan `getNotificationAppLaunchDetails()` di `NotificationService.initialize()`**:
   - Jika `launchDetails?.didNotificationLaunchApp == true` dan `payload` tersedia, parse JSON payload dan arahkan ke `_queueOrHandleNotificationRoute(...)`.
3. **Lengkapi Routing di `_handleNotificationRoute()`**:
   - Tambahkan kondisi eksplisit:
     - `screen == 'notification' || screen == 'notifikasi' || screen == 'notifications'` → buka `NotificationScreenV2`.
   - Saat memanggil `_handleNotificationRoute` dari `RemoteMessage` (`onMessageOpenedApp` / `getInitialMessage`), gabungkan `message.data` dengan `title: message.data['title'] ?? message.notification?.title` dan `body: message.data['body'] ?? message.notification?.body`.
   - Tambahkan `.catchError(...)` pada `PengumumanService.getPengumumanBySlug(...)` agar tetap membuka `NotificationScreenV2` jika gagal mengambil detail pengumuman.
   - Jika `screen` tidak dikenali / kosong, arahkan ke `NotificationScreenV2` (atau `NotificationDetailScreenV2` bila ada `title`/`body` spesifik) agar klik notifikasi selalu mendarat ke halaman yang jelas.

---

## Bagian 2 — Optimasi Efisiensi & Kebersihan Kode Flutter

### 1. Audit & Penghapusan Layar Legacy V1 (`lib/screens/`)
- **Masalah**: Terdapat 26+ file layar versi lama di `lib/screens/` yang sebagian besar sudah digantikan oleh `lib/screens_v2/`.
- **Tindakan**:
  - Cek seluruh `import` di `lib/` untuk memetakan file `lib/screens/` mana yang masih aktif dipakai (mis. `splash_screen.dart`, `access_code_screen.dart`, `blocked_screen.dart`).
  - Arsipkan atau hapus file layar V1 yang sudah tidak direferensikan agar codebase lebih ringan dan mudah dicari.

### 2. Modularisasi File Monolitik (> 1.000 Baris)
- **Masalah**: Total kode Dart mencapai **63.562 baris** dengan 16+ file melebihi 1.000 baris (`offline_sync_manager.dart` 2.355 baris, `database_helper.dart` 2.278 baris, `detail_brosur_screen_v2.dart` 1.412 baris, `home_screen_v2.dart` 1.210 baris, dll.).
- **Tindakan**:
  - Pecah UI layar besar ke `lib/screens_v2/components/<fitur>/` (mengikuti pola `components/brosur/`, `components/quran/`, `components/ai_chat/`).
  - Pisahkan query SQLite di `database_helper.dart` per domain (mis. `brosur_dao.dart`, `hadist_dao.dart`, `quran_dao.dart`) tanpa mengubah skema tabel.

### 3. Optimasi Hive & Sinkronisasi Notifikasi
- **Masalah**:
  - `syncRemoteAnnouncements()` dipanggil saat `NotificationService.initialize()` dan dipanggil ulang setiap kali `NotificationScreenV2` dibuka.
  - `getUnreadCount()` melakukan `jsonDecode` seluruh item di Hive box setiap kali unread count diperbarui.
- **Tindakan**:
  - Tambahkan *cooldown* (mis. minimal 30–60 detik) pada `syncRemoteAnnouncements()` kecuali dipaksa via pull-to-refresh (`force: true`).
  - Optimalkan pembacaan unread count agar tidak melakukan parse berulang saat tidak ada perubahan box.

### 4. Sentralisasi HTTP & Supabase Calls ke Layer `services/`
- **Masalah**: Beberapa `StatefulWidget` (`brosur_screen_v2.dart`, `detail_brosur_screen_v2.dart`, `kitab_detail_screen_v2.dart`) memanggil `http.get` dan `Supabase.instance.client` langsung di dalam widget.
- **Tindakan**:
  - Pindahkan pemanggilan API/Supabase tersebut ke service khusus (mis. `KitabService` / `BrosurService`) agar timeout, fallback offline, dan caching seragam.

---

## Checklist Eksekusi

### Tahap 1 — Fix Klik Push Notifikasi (Cepat & Berdampak Langsung)
- [x] Perbarui `lib/services/notification_service.dart` (pending route, `getNotificationAppLaunchDetails`, route `NotificationScreenV2`, fallback `message.notification`, `.catchError`).
- [x] Panggil `NotificationService.markAppReady()` di `lib/screens_v2/home_screen_v2.dart` setelah halaman siap.
- [x] Verifikasi dengan `flutter analyze` (`No issues found!`) *(uji tap langsung pada device fisik/emulator untuk Foreground, Background, dan Terminated dilakukan di perangkat)*.

### Tahap 2 — Efisiensi & Pembersihan Bertahap
- [x] Pemetaan `lib/screens/` & penghapusan 5 file V1 yang benar-benar tidak terpakai (`book_reader_screen.dart`, `version_selection_screen.dart`, dan 3 widget `dummy/widgets/`). *(51 file lain di `lib/screens/` masih saling direferensikan oleh `settings_screen.dart`, `home_screen_tablet.dart`, `splash_screen.dart`, dll. sehingga dipertahankan agar aman.)*
- [x] Tambah cooldown 60 detik `syncRemoteAnnouncements()` & optimasi cache `getUnreadCount()` / `refreshUnreadCount()` di `NotificationService`.
- [x] Modularisasi lanjutan `brosur_screen_v2.dart`: Tab Kitab (`BrosurKitabSection`, `QuranKitabCard`, `HadistKitabCard`) dan Tab Tahun (`BrosurTahunSection`) dipindah ke `lib/screens_v2/components/brosur/`.
- [ ] Modularisasi bertahap layar besar lain (`home_screen_v2.dart`, `detail_brosur_screen_v2.dart`, `database_helper.dart`) ke `components/` & DAO terpisah bila diperlukan di sprint berikutnya.

---

## Bagian 3 — Load Kitab Bertahap Per 5 Kitab (`+5`) & Dampaknya ke Fetching

### 1. Mekanisme Load Per 5 Kitab di Flutter (`BrosurKitabSection`)
Alih-alih langsung membuka seluruh daftar setelah 5 teratas (*all-or-nothing*), `BrosurKitabSection` dapat menggunakan **incremental pagination per 5 kitab**:
- Awal buka: tampil **5 kitab teratas** (`_visibleCount = 5`).
- Tombol di bawah daftar: **"Muat 5 Kitab Lagi"** (menampilkan sisa berikutnya, mis. `Menampilkan 5 dari 15 Sumber` → `10 dari 15` → `15 dari 15`).
- Setelah semua tampil, tombol berubah menjadi **"Ringkas ke 5 Teratas"**.

### 2. Apakah Ini Mempermudah / Mempercepat Fetching?
Jawabannya berbeda tergantung sisi **UI Render** vs **Network Fetching**:

| Aspek | Dampak Load Per 5 Kitab (`+5`) | Penjelasan Teknis |
| :--- | :--- | :--- |
| **Render UI Flutter** | **Ya, lebih ringan & rapi** | Widget tree hanya membangun 5 kartu dulu per tahap, scroll tetap pendek dan frame awal lebih cepat. |
| **Fetching Daftar Kitab (`/api/hadist/kitab`)** | **Tidak signifikan untuk jumlah saat ini** | `/api/hadist/kitab` hanya mengembalikan **1 JSON kecil** (~10–25 item ringkasan kitab, ukuran hanya beberapa KB). Memecahnya menjadi beberapa request HTTP per 5 kitab justru menambah *latency* bolak-balik jaringan dan tidak bisa berjalan instan saat offline. Jadi untuk daftar kitab, cukup **1x fetch + cache SQLite**, lalu dipaginasi di sisi client (`_visibleCount += 5`). |
| **Fetching Isi Hadits (`KitabDetailScreenV2` / `/api/hadist/items`)** | **Sangat berpengaruh jika server-side** | Untuk data besar (ratusan/ribuan butir hadits di dalam satu kitab), **server-side pagination** (`limit` & `offset` / per halaman) memang wajib agar fetching API hemat kuota, cepat, dan tidak membebani memori. |

### Checklist Tambahan
- [x] Ubah tombol di `lib/screens_v2/components/brosur/brosur_kitab_section.dart` dari toggle semua menjadi bertahap **`+5` kitab per klik** (`_visibleCount += 5`), lengkap dengan info `Menampilkan X dari Y Sumber` (`Muat N Kitab Lagi (X/Y)`) dan tombol ringkas kembali ke 5 teratas.
