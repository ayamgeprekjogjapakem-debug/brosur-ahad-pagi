import { NextResponse } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { createAdminClient } from '@/utils/supabase/admin';

async function verifyAdminUser() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;

  const { data: profile } = await supabase
    .from('profiles')
    .select('role, is_active')
    .eq('id', user.id)
    .single();

  if (!profile?.is_active || (profile.role !== 'admin' && profile.role !== 'super-admin')) {
    return null;
  }
  return user;
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await verifyAdminUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized / Forbidden' }, { status: 401 });
    }

    const adminSupabase = createAdminClient();
    const { error } = await adminSupabase
      .from('pengumuman')
      .delete()
      .eq('id', id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ success: true, id });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const user = await verifyAdminUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized / Forbidden' }, { status: 401 });
    }

    const adminSupabase = createAdminClient();
    const body = await request.json();
    const updatePayload: Record<string, any> = {
      ...body,
      updated_at: new Date().toISOString(),
    };

    let updatedData: any = null;
    let updateError: any = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const { data, error } = await adminSupabase
        .from('pengumuman')
        .update(updatePayload)
        .eq('id', id)
        .select()
        .single();

      if (!error && data) {
        updatedData = data;
        updateError = null;
        break;
      }

      updateError = error;
      const msg = error?.message || '';
      const missingColMatch =
        msg.match(/Could not find the '([^']+)' column of 'pengumuman'/i) ||
        msg.match(/column ["']?([a-zA-Z0-9_]+)["']? of relation ["']?pengumuman["']? does not exist/i);

      if (missingColMatch?.[1] && missingColMatch[1] in updatePayload) {
        delete updatePayload[missingColMatch[1]];
        continue;
      }
      break;
    }

    if (updateError || !updatedData) {
      return NextResponse.json(
        { error: updateError?.message || 'Gagal memperbarui pengumuman' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true, data: updatedData });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
