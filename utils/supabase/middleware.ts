import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { getHomePathForRole, isMasterSuperAdminEmail, normalizeRole } from '@/utils/authRoles';

export async function updateSession(request: NextRequest) {
  const requestHeaders = new Headers(request.headers);
  requestHeaders.delete('x-verified-user-email');
  requestHeaders.delete('x-verified-user-role');
  requestHeaders.delete('x-verified-user-active');

  let supabaseResponse = NextResponse.next({
    request: {
      headers: requestHeaders,
    },
  });

  const pathname = request.nextUrl.pathname;

  // Normalisasi typo /dashbord -> /dashboard
  if (pathname === '/dashbord' || pathname.startsWith('/dashbord/')) {
    const fixedUrl = request.nextUrl.clone();
    fixedUrl.pathname = pathname.replace(/^\/dashbord/, '/dashboard');
    return NextResponse.redirect(fixedUrl);
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'placeholder-anon-key';

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request: {
            headers: requestHeaders,
          },
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const isDashboardRoute = pathname === '/dashboard' || pathname.startsWith('/dashboard/');
  const isAdminRoute = pathname === '/admin' || pathname.startsWith('/admin/');
  const isLoginRoute = pathname === '/login';

  // Jalankan auth round-trip hanya pada rute terproteksi (/dashboard, /admin) & /login
  let user = null;
  if (isDashboardRoute || isAdminRoute || isLoginRoute) {
    const {
      data: { user: fetchedUser },
    } = await supabase.auth.getUser();
    user = fetchedUser;
  }

  if ((isDashboardRoute || isAdminRoute) && !user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Penegakan routing mutlak berbasis role di Proxy/Middleware:
  //   - role 'admin'       -> /admin
  //   - role 'super-admin' -> /dashboard
  //   - selain itu         -> ditolak masuk /admin & /dashboard
  if (user && (isDashboardRoute || isAdminRoute || isLoginRoute)) {
    let profile: { role?: string | null; is_active?: boolean | null } | null = null;

    const { data: byId } = await supabase
      .from('profiles')
      .select('role, is_active')
      .eq('id', user.id)
      .maybeSingle();
    profile = byId;

    if (!profile && user.email) {
      const { data: byEmail } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('email', user.email)
        .maybeSingle();
      profile = byEmail;
    }

    // Prioritas 1: profiles.role di DB. Fallback hanya jika row profiles tidak ditemukan.
    const role = profile?.role
      ? normalizeRole(profile.role)
      : isMasterSuperAdminEmail(user.email)
      ? ('superadmin' as const)
      : normalizeRole(user.user_metadata?.role);

    const isActive = profile ? profile.is_active !== false : true;

    if (!isActive || (role !== 'admin' && role !== 'superadmin')) {
      if (isDashboardRoute || isAdminRoute) {
        const deniedUrl = request.nextUrl.clone();
        deniedUrl.pathname = '/login';
        deniedUrl.searchParams.set('error', 'unauthorized');
        return NextResponse.redirect(deniedUrl);
      }
      return supabaseResponse;
    }

    const homePath = getHomePathForRole(role);
    if (homePath) {
      if (isLoginRoute) {
        const targetUrl = request.nextUrl.clone();
        targetUrl.pathname = homePath;
        targetUrl.search = '';
        return NextResponse.redirect(targetUrl);
      }
      if (isDashboardRoute && role !== 'superadmin') {
        const targetUrl = request.nextUrl.clone();
        targetUrl.pathname = '/admin';
        targetUrl.search = '';
        return NextResponse.redirect(targetUrl);
      }
      if (isAdminRoute && role !== 'admin') {
        const targetUrl = request.nextUrl.clone();
        targetUrl.pathname = '/dashboard';
        targetUrl.search = '';
        return NextResponse.redirect(targetUrl);
      }
    }

    // Teruskan identitas terverifikasi ke Server Layout agar tidak query ulang
    requestHeaders.set('x-verified-user-email', user.email || '');
    requestHeaders.set('x-verified-user-role', role);
    requestHeaders.set('x-verified-user-active', isActive ? 'true' : 'false');

    const existingCookies = supabaseResponse.cookies.getAll();
    supabaseResponse = NextResponse.next({
      request: {
        headers: requestHeaders,
      },
    });
    existingCookies.forEach((c) => supabaseResponse.cookies.set(c));
  }

  return supabaseResponse;
}
