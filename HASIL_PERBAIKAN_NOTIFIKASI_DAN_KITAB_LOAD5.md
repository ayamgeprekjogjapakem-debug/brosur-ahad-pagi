# Hasil Implementasi: Perbaikan Klik Push Notifikasi & Load Kitab Bertahap (+5)

Tanggal: 13 Desember 2026

## 1. Perbaikan Klik Push Notifikasi dari Notif Bar Device

### Perubahan di `lib/services/notification_service.dart`
- **Pending Notification Route (`_queueOrHandleNotificationRoute` & `markAppReady`)**:
  - Ketika notifikasi diklik saat aplikasi masih berada di `SplashScreen` (kondisi *terminated* / cold-start), payload disimpan ke `_pendingRouteData` dan baru dieksekusi setelah `HomeScreenV2` siap via `NotificationService.markAppReady()`, sehingga halaman tujuan tidak lagi tertimpa oleh `SplashScreen.pushReplacement`.
- **Dukungan Cold-Start Local Notification (`getNotificationAppLaunchDetails`)**:
  - Menambahkan pengecekan `_localNotifications.getNotificationAppLaunchDetails()` di `NotificationService.initialize()` agar tap pada notifikasi lokal (`showBrosurNotification`, `showTestNotification`, atau foreground `_showLocalNotification`) saat aplikasi tertutup tetap membuka halaman tujuan.
- **Routing Eksplisit ke `NotificationScreenV2`**:
  - `_handleNotificationRoute` kini menangani `screen == 'notification' || screen == 'notifikasi' || screen == 'notifications'` untuk membuka `NotificationScreenV2`.
  - Menambahkan `_mergeRemoteData(message)` agar `title` dan `body` dari `message.notification` tetap terbawa saat `message.data` tidak menyertakannya.
  - Menambahkan `.catchError(...)` pada `PengumumanService.getPengumumanBySlug(...)` dengan fallback ke `NotificationScreenV2`, serta fallback ke `NotificationScreenV2` bila `title` dan `body` kosong.
- **Efisiensi Sinkronisasi (`syncRemoteAnnouncements`)**:
  - Menambahkan cooldown **60 detik** (`_lastSyncAt`) kecuali `force: true` agar tidak memanggil Supabase berulang kali saat startup dan saat layar notifikasi dibuka berdekatan.

### Perubahan di `lib/screens_v2/home_screen_v2.dart`
- Memanggil `NotificationService.markAppReady()` di `initState` melalui `WidgetsBinding.instance.addPostFrameCallback` setelah `HomeScreenV2` terpasang.

---

## 2. Load Kitab Bertahap Per 5 Kitab (`+5`)

### Perubahan di `lib/screens_v2/components/brosur/brosur_kitab_section.dart`
- Mengganti toggle all-or-nothing menjadi **pagination bertahap per 5 kitab**:
  - Awal tampil **5 kitab teratas** (`_visibleCount = 5`).
  - Tombol di bawah daftar: **`Muat 5 Kitab Lagi (X/Y)`** (atau sesuai sisa item), menambah `_visibleCount` sebanyak `5` setiap kali diklik.
  - Setelah semua kitab tampil, tombol berubah menjadi **`Ringkas ke 5 Teratas`**.

---

## 3. Verifikasi

- `flutter analyze lib/services/notification_service.dart lib/screens_v2/home_screen_v2.dart lib/screens_v2/components/brosur/brosur_kitab_section.dart`
  - Hasil: **`No issues found!`**
