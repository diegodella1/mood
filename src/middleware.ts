import { NextRequest, NextResponse } from 'next/server';
import { allowedOrigin } from '@/lib/request-origin';

const SECURITY_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(self)',
  'X-DNS-Prefetch-Control': 'off',
};

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  const journalApi = ['/api/circles','/api/followed-city','/api/mood-events','/api/account/game-data'].includes(pathname) || pathname === '/api/checkins' || pathname === '/api/journal' || pathname === '/api/health' ||
    pathname === '/api/users/bootstrap' || pathname === '/api/users/me' ||
    pathname === '/api/account' || pathname === '/api/account/restore' ||
    pathname === '/api/account/recovery-key';
  if (pathname.startsWith('/api/') && !journalApi) {
    return NextResponse.json({ error: 'Esta función de la versión anterior ya no está disponible.' }, { status: 410 });
  }
  if (pathname.startsWith('/api/') && !['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    const origin = request.headers.get('origin');
    if (!allowedOrigin(origin, request.headers.get('host'), process.env.NEXT_PUBLIC_APP_URL) || request.headers.get('sec-fetch-site') === 'cross-site') {
      return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 });
    }
    if (!request.headers.get('content-type')?.includes('application/json')) {
      return NextResponse.json({ error: 'Se requiere JSON.' }, { status: 415 });
    }
  }
  if (/^\/(admin|results|leaderboard|guide|about|recovery|docs)(\/|$)/.test(pathname)) {
    return NextResponse.redirect(new URL(pathname === '/recovery' ? '/settings' : '/', request.url));
  }

  if (
    pathname.startsWith('/admin') &&
    pathname !== '/admin/login' &&
    !request.cookies.get('gp_admin')?.value
  ) {
    const loginUrl = new URL('/admin/login', request.url);
    const redirectResponse = NextResponse.redirect(loginUrl);
    applySecurityHeaders(redirectResponse);
    return redirectResponse;
  }

  const response = NextResponse.next();
  if (pathname.startsWith('/api/') || pathname.startsWith('/s/')) {
    response.headers.set('Cache-Control', 'private, no-store');
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  }
  applySecurityHeaders(response);
  return response;
}

function applySecurityHeaders(response: NextResponse) {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|icons/|manifest.json).*)',
  ],
};
