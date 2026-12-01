import { NextRequest, NextResponse } from 'next/server';
import { hmacSha256Hex, timingSafeEqualString } from '@/lib/crypto-auth';

export const USER_SESSION_COOKIE = process.env.NODE_ENV === 'production' ? '__Host-mood_session' : 'mood_session';
export const ADMIN_SESSION_COOKIE = 'gp_admin';

const USER_SESSION_MAX_AGE = 60 * 60 * 24 * 400;
const ADMIN_SESSION_MAX_AGE = 60 * 60 * 8;

function getSessionSecret(): string {
  const secret =
    process.env.SESSION_SECRET ||
    process.env.CRON_SECRET ||
    process.env.ADMIN_SECRET ||
    '';

  if (!secret || secret.length < 32) {
    throw new Error('SESSION_SECRET is not configured or is too short');
  }

  return secret;
}

function cookieSecure(): boolean {
  return process.env.NODE_ENV === 'production';
}

export function signUserSession(userId: string, issuedAt = Date.now()): string {
  const payload = `${userId}.${issuedAt}`;
  const signature = hmacSha256Hex(getSessionSecret(), `user:${payload}`);
  return `${payload}.${signature}`;
}

export function verifyUserSession(token: string | undefined | null): string | null {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [userId, timestamp, signature] = parts;
  if (!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(userId)) return null;
  const issuedAt = Number(timestamp);
  if (!Number.isFinite(issuedAt) || issuedAt > Date.now() || Date.now() - issuedAt > USER_SESSION_MAX_AGE * 1000) return null;
  const expected = hmacSha256Hex(getSessionSecret(), `user:${userId}.${timestamp}`);
  if (!timingSafeEqualString(signature, expected)) {
    return null;
  }

  return userId;
}

export function signAdminSession(issuedAt = Date.now()): string {
  const payload = `admin.${issuedAt}`;
  const signature = hmacSha256Hex(getSessionSecret(), payload);
  return `${payload}.${signature}`;
}

export function verifyAdminSession(
  token: string | undefined | null,
  maxAgeMs = ADMIN_SESSION_MAX_AGE * 1000
): boolean {
  if (!token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'admin') return false;

  const issuedAt = Number(parts[1]);
  const signature = parts[2];
  if (!Number.isFinite(issuedAt) || !signature) return false;
  if (Date.now() - issuedAt > maxAgeMs || Date.now() < issuedAt) return false;

  const expected = hmacSha256Hex(getSessionSecret(), `admin.${issuedAt}`);
  return timingSafeEqualString(signature, expected);
}

export function getSessionUserId(request: NextRequest): string | null {
  const current = verifyUserSession(request.cookies.get(USER_SESSION_COOKIE)?.value);
  if (current) return current;
  // Preserve valid older Mood sessions without accepting cookies signed by other apps.
  for (const cookie of request.cookies.getAll('gp_session')) {
    const legacy = verifyUserSession(cookie.value);
    if (legacy) return legacy;
  }
  return null;
}

export function hasAdminSession(request: NextRequest): boolean {
  return verifyAdminSession(request.cookies.get(ADMIN_SESSION_COOKIE)?.value);
}

export type SessionResult =
  | { ok: true; userId: string }
  | { ok: false; response: NextResponse };

export function requireUser(request: NextRequest): SessionResult {
  const userId = getSessionUserId(request);
  if (!userId) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    };
  }
  return { ok: true, userId };
}

export function applyUserSessionCookie(response: NextResponse, userId: string): NextResponse {
  response.cookies.set(USER_SESSION_COOKIE, signUserSession(userId), {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'lax',
    path: '/',
    maxAge: USER_SESSION_MAX_AGE,
  });
  return response;
}

export function applyAdminSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(ADMIN_SESSION_COOKIE, signAdminSession(), {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'strict',
    path: '/',
    maxAge: ADMIN_SESSION_MAX_AGE,
  });
  return response;
}

export function clearAdminSessionCookie(response: NextResponse): NextResponse {
  response.cookies.set(ADMIN_SESSION_COOKIE, '', {
    httpOnly: true,
    secure: cookieSecure(),
    sameSite: 'strict',
    path: '/',
    maxAge: 0,
  });
  return response;
}

export function getClientIp(request: NextRequest): string {
  // Cloudflare overwrites this header; client-supplied X-Forwarded-For may contain spoofed prefixes.
  const cloudflareIp = request.headers.get('cf-connecting-ip');
  if (cloudflareIp) return cloudflareIp;
  const forwarded = request.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0]?.trim() || 'unknown';
  }
  return request.headers.get('x-real-ip') || request.headers.get('cf-connecting-ip') || 'unknown';
}
