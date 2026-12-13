# Evaluasi & Rencana Pembaruan: Ikon Line Clean & Pesan Status Ramah Admin/Pengguna

Dokumen ini merupakan evaluasi terhadap [DOKUMENTASI_NOTIFIKASI_UNDUHAN_BROSUR.md](file:///Users/rifqiwariyanto/Documents/GitHub/NEXTJS/brosur-ahad-pagi/DOKUMENTASI_NOTIFIKASI_UNDUHAN_BROSUR.md) untuk:
1. Mengganti **emoji** pada notifikasi dan pesan UI dengan **ikon garis (*line icon*) yang bersih** sesuai design system (Lucide Icons di Web, Material Outlined/Rounded di Flutter).
2. Mengubah **kode status HTTP mentah (`400`, `401`, `402`, `403`, `422`, `500`)** menjadi **pesan yang ramah pengguna** sekaligus menyediakan **catatan umpan balik (*error feedback note*) khusus untuk Admin**.

---

## 1. Evaluasi Penggunaan Emoji → Ikon Line & Clean

### Kondisi Saat Ini
Beberapa judul notifikasi dan log masih memakai emoji berwarna bawaan OS:
- `utils/hadistPushNotif.ts`: `📚 Pembaruan Dalil & Hadits Tersedia`, `🔄 Penyesuaian Data Dalil & Kitab`, `🗑️ Pembersihan & Pembaruan Dalil`
- `app/admin/data-brosur/new/page.tsx` & `home_screen_v2.dart`: `📖 Brosur Baru: ...`
- `lib/services/notification_service.dart`: `✅ FCM Subscribed: ...`

### Perubahan yang Direkomendasikan
- **Judul & Isi Push Notifikasi (FCM):**
  - Hilangkan emoji agar tampil seragam, formal, dan rapi di seluruh perangkat Android/iOS:
    - `Pembaruan Dalil & Hadits Tersedia`
    - `Penyesuaian Data Dalil & Kitab`
    - `Pembersihan & Pembaruan Dalil`
    - `Brosur Baru: {judul}`
- **UI In-App Web (Next.js — `GlobalSnackbarHost.tsx` / `lucide-react`):**
  - Gunakan ikon line `lucide-react` (`CheckCircle2`, `RefreshCw`, `Trash2`, `BookOpen`, `AlertCircle`) dengan warna aksen emerald/slate/amber/rose.
- **UI In-App Flutter (`NotificationScreenV2`, `UpdateBrosurScreenV2`, `UpdateDataCard`):**
  - Gunakan ikon line Material (`Icons.menu_book_outlined`, `Icons.sync_rounded`, `Icons.delete_outline_rounded`, `Icons.notifications_none_rounded`, `Icons.info_outline_rounded`) di dalam container ber-radius lembut (`BorderRadius.circular(10)`).

---

## 2. Evaluasi Status Kode → Pesan Ramah Pengguna & Note Error Feedback Admin

Menampilkan angka seperti `HTTP 402`, `HTTP 422`, `HTTP 403`, atau `HTTP 500` membingungkan pengguna biasa maupun admin non-teknis. Sebagai gantinya, sistem memetakan status tersebut ke **pesan ramah + catatan tindak lanjut admin**:

| Kondisi / Sumber | Pesan Ramah untuk Pengguna / UI | Note Error Feedback untuk Admin (Tindakan yang Disarankan) |
|---|---|---|
| **Input belum lengkap** *(sebelumnya 400)* | *"Mohon lengkapi judul dan isi pesan terlebih dahulu."* | **Catatan Admin:** Pastikan kolom judul, isi notifikasi, dan target pengiriman sudah terisi sebelum mengirim. |
| **Sesi berakhir / belum login** *(sebelumnya 401)* | *"Sesi Anda telah berakhir. Silakan masuk kembali untuk melanjutkan."* | **Catatan Admin:** Login ulang melalui halaman `/login` agar token sesi diperbarui. |
| **Akses ditolak / bukan admin** *(sebelumnya 403)* | *"Maaf, Anda tidak memiliki izin untuk melakukan tindakan ini."* | **Catatan Admin:** Akun harus memiliki role `Admin` atau `Super Admin` yang berstatus aktif di tabel `profiles`. |
| **Kuota / Budget AI habis** *(sebelumnya 402 / 422)* | *"Layanan ekstraksi AI sedang mencapai batas pemakaian sementara."* | **Catatan Admin:** Saldo/budget provider AI (SumoPod / OpenRouter) telah habis. Isi ulang kuota atau ganti provider/model di menu **Pengaturan AI**, lalu ulangi proses (data yang sudah berhasil tetap tersimpan). |
| **Kredensial FCM belum aktif** *(sebelumnya mode simulated)* | *"Data tersimpan, namun notifikasi ke perangkat belum terkirim."* | **Catatan Admin:** `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, atau `FIREBASE_PRIVATE_KEY` belum disetel di environment server. |
| **Gangguan server / jaringan** *(sebelumnya 500)* | *"Terjadi kendala sementara saat menghubungi server. Silakan coba beberapa saat lagi."* | **Catatan Admin:** Periksa koneksi internet, status Supabase, atau log server pada endpoint terkait. |

---

## 3. Rencana Implementasi Kode (Langkah Berikutnya)

1. **Buat Helper Mapping Pesan Ramah (`utils/friendlyError.ts`):**
   - Fungsi `mapErrorToAdminFeedback(errorOrStatus, context)` yang menerjemahkan error HTTP/API menjadi `{ title, userMessage, adminNote, severity }` tanpa menampilkan kode status mentah.
2. **Bersihkan Emoji di `utils/hadistPushNotif.ts`, `app/admin/data-brosur/new/page.tsx`, & `home_screen_v2.dart`:**
   - Hapus seluruh karakter emoji dari teks notifikasi dan gunakan ikon line *clean* pada komponen UI Web (`lucide-react`) dan Flutter (`Icons.*_outlined` / `*_rounded`).
3. **Integrasikan ke Snackbar Global (`GlobalSnackbarHost.tsx`) & Halaman Admin/Dashboard:**
   - Tampilkan pesan utama yang ramah + *sub-note* feedback admin yang jelas di snackbar atas-kanan maupun banner alert halaman.
