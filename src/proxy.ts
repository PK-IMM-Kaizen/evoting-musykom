import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isSupabaseConfigured, getPublicEnv } from '@/lib/env';
import { sessionCookieOptions } from '@/lib/supabase/cookies';
import { fetchWithTimeout } from '@/lib/supabase/fetch';

const PROTECTED_PREFIXES = ['/dashboard', '/admin'];

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request });

  const isProtectedRoute = PROTECTED_PREFIXES.some((prefix) =>
    request.nextUrl.pathname.startsWith(prefix)
  );

  // Jika Supabase belum dikonfigurasi pada fase inisialisasi lokal,
  // halaman publik tetap dapat diakses sementara rute terproteksi diarahkan ke /login.
  if (!isSupabaseConfigured()) {
    if (isProtectedRoute) {
      const loginUrl = new URL('/login', request.url);
      return NextResponse.redirect(loginUrl);
    }
    return response;
  }

  const env = getPublicEnv();
  let updatedResponse = response;

  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL!,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      global: { fetch: fetchWithTimeout },
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          updatedResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            updatedResponse.cookies.set(name, value, sessionCookieOptions(options))
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (isProtectedRoute && !user) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  return updatedResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
