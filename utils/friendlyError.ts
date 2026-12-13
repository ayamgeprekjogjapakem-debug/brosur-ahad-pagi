/**
 * Helper untuk mengubah error teknis / kode status HTTP menjadi pesan ramah pengguna
 * beserta catatan tindak lanjut (adminNote) yang jelas untuk Admin.
 */

export interface AdminErrorFeedback {
  title: string;
  userMessage: string;
  adminNote: string;
  severity: 'warning' | 'error' | 'info';
}

export function mapErrorToAdminFeedback(
  errorOrStatus: unknown,
  context?: string
): AdminErrorFeedback {
  const raw =
    typeof errorOrStatus === 'number'
      ? String(errorOrStatus)
      : errorOrStatus instanceof Error
      ? errorOrStatus.message
      : String(errorOrStatus || '');

  const lower = raw.toLowerCase();

  if (lower.includes('exceededbudget') || lower.includes('402') || lower.includes('422') || lower.includes('budget') || lower.includes('kuota')) {
    return {
      title: 'Batas Pemakaian AI Tercapai',
      userMessage: 'Layanan ekstraksi AI sedang mencapai batas pemakaian sementara.',
      adminNote:
        'Catatan Admin: Saldo atau kuota provider AI (SumoPod / OpenRouter) habis. Isi ulang saldo atau ganti model/provider di menu Pengaturan AI, lalu ulangi proses.',
      severity: 'warning',
    };
  }

  if (lower.includes('401') || lower.includes('unauthorized') || lower.includes('belum login')) {
    return {
      title: 'Sesi Berakhir',
      userMessage: 'Sesi Anda telah berakhir. Silakan masuk kembali untuk melanjutkan.',
      adminNote: 'Catatan Admin: Lakukan login ulang melalui halaman /login untuk memperbarui sesi.',
      severity: 'warning',
    };
  }

  if (lower.includes('403') || lower.includes('forbidden') || lower.includes('izin')) {
    return {
      title: 'Akses Dibatasi',
      userMessage: 'Anda tidak memiliki izin untuk melakukan tindakan ini.',
      adminNote: 'Catatan Admin: Pastikan akun memiliki role Admin atau Super Admin yang berstatus aktif di tabel profiles.',
      severity: 'error',
    };
  }

  if (lower.includes('400') || lower.includes('wajib diisi')) {
    return {
      title: 'Data Belum Lengkap',
      userMessage: 'Mohon lengkapi seluruh kolom wajib terlebih dahulu.',
      adminNote: 'Catatan Admin: Periksa kembali judul, isi pesan, atau target pengiriman sebelum menyimpan/mengirim.',
      severity: 'warning',
    };
  }

  if (lower.includes('429') || lower.includes('rate limit') || lower.includes('terlalu banyak')) {
    return {
      title: 'Permintaan Terlalu Cepat',
      userMessage: 'Sistem sedang membatasi permintaan sementara karena antrean padat.',
      adminNote: 'Catatan Admin: Tunggu beberapa detik lalu coba ulangi proses secara bertahap.',
      severity: 'warning',
    };
  }

  if (lower.includes('simulated') || lower.includes('firebase')) {
    return {
      title: 'Mode Simulasi Notifikasi',
      userMessage: 'Data tersimpan, namun notifikasi ke perangkat belum terkirim.',
      adminNote:
        'Catatan Admin: Kredensial Firebase Service Account (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY) belum aktif di server.',
      severity: 'info',
    };
  }

  return {
    title: context ? `Kendala pada ${context}` : 'Kendala Sementara Server',
    userMessage: 'Terjadi kendala sementara saat menghubungi server. Silakan coba beberapa saat lagi.',
    adminNote: 'Catatan Admin: Periksa koneksi jaringan, status Supabase, atau log server pada modul terkait.',
    severity: 'error',
  };
}
