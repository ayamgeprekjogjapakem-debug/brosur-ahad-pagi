import { mapErrorToAdminFeedback } from '@/utils/friendlyError';

export type HadistSyncChangeKind = 'extract' | 'adjust' | 'delete';

export interface HadistPushNotifResult {
  status: 'sent' | 'simulated' | 'failed';
  message: string;
}

export interface SendHadistSyncNotifOptions {
  kind: HadistSyncChangeKind;
  itemCount: number;
  brosurCount?: number;
  sampleTitle?: string;
  kitabName?: string;
}

/**
 * Mengirim 1 push notification ringkasan ke topik `hadits_update` (Flutter -> UpdateBrosurScreenV2)
 * setiap kali ada penambahan, penyesuaian ulang, atau penghapusan data dalil.
 */
export async function sendHadistSyncPushNotification(
  opts: SendHadistSyncNotifOptions
): Promise<HadistPushNotifResult> {
  const { kind, itemCount, brosurCount = 0, sampleTitle, kitabName } = opts;

  let title = 'Pembaruan Dalil & Hadits Tersedia';
  let body = `${itemCount} data dalil diperbarui. Ketuk untuk menyinkronkan database offline.`;

  if (kind === 'extract') {
    title = 'Pembaruan Dalil & Hadits Tersedia';
    body =
      brosurCount === 1 && sampleTitle
        ? `${itemCount} dalil dari "${sampleTitle}" telah diekstrak. Ketuk untuk mengunduh pembaruan offline.`
        : `${itemCount} dalil baru dari ${brosurCount || 1} brosur siap diunduh untuk mode offline.`;
  } else if (kind === 'adjust') {
    title = 'Penyesuaian Data Dalil & Kitab';
    if (sampleTitle) {
      body = `Penyesuaian ulang ${itemCount} dalil dari "${sampleTitle}" selesai. Ketuk untuk perbarui data offline.`;
    } else if (kitabName) {
      body = `${itemCount} data pada "${kitabName}" telah disesuaikan. Ketuk untuk sinkronisasi pembaruan offline.`;
    } else {
      body = `${itemCount} data dalil telah disesuaikan ulang. Ketuk untuk perbarui database offline.`;
    }
  } else if (kind === 'delete') {
    title = 'Pembersihan & Pembaruan Dalil';
    body = `${itemCount} data dalil dihapus/dibersihkan di server. Ketuk untuk sinkronkan database offline.`;
  }

  try {
    const res = await fetch('/api/notifications/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetType: 'topic',
        target: 'hadits_update',
        title,
        body,
        screen: 'update_brosur',
        extraData: {
          type: 'hadits_update',
          action: 'sync_hadist',
          change_kind: kind,
          dalil_count: String(itemCount),
          brosur_count: String(brosurCount),
        },
      }),
    });

    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.success) {
      const fb = mapErrorToAdminFeedback(json?.error || res.status, 'Notifikasi Unduhan Flutter');
      return {
        status: 'failed',
        message: `${fb.userMessage} ${json?.adminNote || fb.adminNote}`,
      };
    }

    if (json?.mode === 'simulated') {
      const fb = mapErrorToAdminFeedback('simulated');
      return {
        status: 'simulated',
        message: `Notif pembaruan (${kind}, ${itemCount} item) berstatus simulasi. ${fb.adminNote}`,
      };
    }

    return {
      status: 'sent',
      message: `Push notifikasi pembaruan terkirim ke perangkat Flutter (topik hadits_update • ${itemCount} item).`,
    };
  } catch (err: any) {
    const fb = mapErrorToAdminFeedback(err, 'Notifikasi Unduhan Flutter');
    return {
      status: 'failed',
      message: `${fb.userMessage} ${fb.adminNote}`,
    };
  }
}
