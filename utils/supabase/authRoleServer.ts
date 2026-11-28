import type { User } from '@supabase/supabase-js';
import { createAdminClient } from '@/utils/supabase/admin';
import { AppRole, isMasterSuperAdminEmail, normalizeRole } from '@/utils/authRoles';

export interface ResolvedUserAccess {
  role: AppRole;
  rawRole: string;
  isActive: boolean;
}

/**
 * Mengambil role & status aktif user dari tabel profiles (sumber utama/authoritative)
 * menggunakan Admin Client agar bebas RLS. Fallback ke user_metadata & master email
 * hanya jika baris profile belum ada di database.
 */
export async function resolveServerUserAccess(user: User): Promise<ResolvedUserAccess> {
  const isMasterFallback = isMasterSuperAdminEmail(user.email);
  let profile: { role?: string | null; is_active?: boolean | null } | null = null;

  try {
    const adminSupabase = createAdminClient();
    const { data: byId } = await adminSupabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', user.id)
      .maybeSingle();

    profile = byId;

    if (!profile && user.email) {
      const { data: byEmail } = await adminSupabase
        .from('profiles')
        .select('role, is_active')
        .eq('email', user.email)
        .maybeSingle();
      profile = byEmail;
    }
  } catch (err) {
    console.warn('Warning resolving profile via admin client:', err);
  }

  // Prioritas 1: role eksplisit di tabel public.profiles
  if (profile?.role) {
    return {
      role: normalizeRole(profile.role),
      rawRole: profile.role,
      isActive: profile.is_active !== false,
    };
  }

  // Prioritas 2: metadata auth.users atau fallback email master (jika profile belum ada)
  const rawRole = isMasterFallback
    ? 'super-admin'
    : ((user.user_metadata?.role as string) || 'user');

  return {
    role: normalizeRole(rawRole),
    rawRole,
    isActive: profile ? profile.is_active !== false : true,
  };
}
