import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { sendPushNotification } from '@/utils/fcm';

export async function GET(request: Request) {
  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const onlyActive = searchParams.get('active') === 'true';

    let query = supabase
      .from('pengumuman')
      .select('*')
      .order('is_pinned', { ascending: false })
      .order('created_at', { ascending: false });

    if (onlyActive) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const normalized = (data || []).map((row: any) => {
      if (!row.brosur_slug && typeof row.konten === 'string') {
        const match = row.konten.match(/\]\(\/brosur\/([^)\s]+)\)/);
        if (match?.[1]) {
          return { ...row, brosur_slug: match[1] };
        }
      }
      return row;
    });

    return NextResponse.json({ success: true, data: normalized });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized: Harap login terlebih dahulu' }, { status: 401 });
    }

    // Cek role admin / super-admin
    const { data: profile } = await supabase
      .from('profiles')
      .select('role, is_active, name')
      .eq('id', user.id)
      .single();

    const isPermitted = profile?.is_active && (profile.role === 'admin' || profile.role === 'super-admin');
    if (!isPermitted) {
      return NextResponse.json({ error: 'Forbidden: Khusus Admin & Super Admin' }, { status: 403 });
    }

    const adminSupabase = createAdminClient();
    const body = await request.json();
    const {
      judul,
      konten,
      ringkasan,
      kategori = 'info',
      bannerUrl,
      isPinned = false,
      sendPushNotification: shouldNotify = true,
      targetTopic = 'semua_pengguna',
      brosurSlug,
    } = body;

    if (!judul || !konten) {
      return NextResponse.json({ error: 'Judul dan isi pengumuman wajib diisi' }, { status: 400 });
    }

    // Buat slug unik
    const baseSlug = judul
      .toLowerCase()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-');
    const slug = `${baseSlug || 'pengumuman'}-${Date.now().toString().slice(-4)}`;

    const authorName = profile?.name || user.user_metadata?.full_name || user.email?.split('@')[0] || 'Admin';

    let fcmResult: any = null;

    // 1. Kirim Push Notifikasi jika opsi dicentang
    if (shouldNotify) {
      try {
        fcmResult = await sendPushNotification({
          targetType: 'topic',
          target: targetTopic,
          title: judul,
          body: ringkasan || konten.substring(0, 140) + '...',
          screen: kategori === 'brosur' && brosurSlug ? 'detail_brosur' : 'detail_pengumuman',
          slug: kategori === 'brosur' && brosurSlug ? brosurSlug : slug,
          imageUrl: bannerUrl || undefined,
          extraData: {
            type: kategori === 'brosur' && brosurSlug ? 'brosur' : 'pengumuman',
            kategori,
            ...(brosurSlug ? { brosur_slug: brosurSlug, slug_brosur: brosurSlug } : {}),
            pengumuman_slug: slug,
          },
        });

        // Catat ke tabel push_notification_logs agar muncul di riwayat notifikasi
        try {
          await adminSupabase.from('push_notification_logs').insert([
            {
              title: judul,
              body: ringkasan || konten.substring(0, 140),
              target_type: 'topic',
              target: targetTopic,
              screen: kategori === 'brosur' && brosurSlug ? 'detail_brosur' : 'detail_pengumuman',
              slug: kategori === 'brosur' && brosurSlug ? brosurSlug : slug,
              image_url: bannerUrl || null,
              sender_id: user.id,
              sender_email: user.email,
              sender_name: authorName,
              status: fcmResult?.success ? (fcmResult.mode === 'live' ? 'sent' : 'simulated') : 'failed',
              message_id: fcmResult?.messageId || null,
              error_message: fcmResult?.error || null,
              created_at: new Date().toISOString(),
            },
          ]);
        } catch (logErr) {
          console.warn('Gagal mencatat ke push_notification_logs:', logErr);
        }
      } catch (fcmErr) {
        console.error('Gagal mengirim push notifikasi pengumuman:', fcmErr);
      }
    }

    const insertPayload: Record<string, any> = {
      id: crypto.randomUUID(),
      judul,
      slug,
      konten,
      ringkasan: ringkasan || konten.substring(0, 140),
      kategori,
      banner_url: bannerUrl || null,
      is_pinned: Boolean(isPinned),
      is_active: true,
      send_push_notification: Boolean(shouldNotify),
      fcm_message_id: fcmResult?.messageId || null,
      notified_at: fcmResult?.success ? new Date().toISOString() : null,
      author_id: user.id,
      author_name: authorName,
      brosur_slug: brosurSlug?.trim() || null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    // Simpan ke Supabase dengan auto-prune kolom yang belum ada di schema DB (misal brosur_slug)
    let savedData: any = null;
    let insertError: any = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await adminSupabase
        .from('pengumuman')
        .insert([insertPayload])
        .select()
        .single();

      if (!error && data) {
        savedData = data;
        insertError = null;
        break;
      }

      insertError = error;
      const msg = error?.message || '';
      const missingColMatch =
        msg.match(/Could not find the '([^']+)' column of 'pengumuman'/i) ||
        msg.match(/column ["']?([a-zA-Z0-9_]+)["']? of relation ["']?pengumuman["']? does not exist/i);

      if (missingColMatch?.[1] && missingColMatch[1] in insertPayload) {
        delete insertPayload[missingColMatch[1]];
        continue;
      }
      break;
    }

    if (insertError || !savedData) {
      return NextResponse.json(
        { error: `Gagal menyimpan pengumuman ke database: ${insertError?.message || 'Unknown error'}` },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: savedData,
      fcm: fcmResult,
    });
  } catch (err: any) {
    console.error('Error create pengumuman:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
