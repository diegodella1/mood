import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  signUserSession,
  verifyUserSession,
  signAdminSession,
  verifyAdminSession,
  getSessionUserId, USER_SESSION_COOKIE,
} from '@/lib/session';
import { NextRequest } from 'next/server';

describe('user session tokens', () => {
  const previous = process.env.SESSION_SECRET;

  beforeEach(() => {
    process.env.SESSION_SECRET = 'a'.repeat(32);
  });

  afterEach(() => {
    process.env.SESSION_SECRET = previous;
  });

  it('round-trips a user id', () => {
    const userId = '11111111-1111-4111-8111-111111111111';
    const token = signUserSession(userId);
    expect(verifyUserSession(token)).toBe(userId);
  });

  it('ignores invalid cookies from other apps and preserves valid legacy sessions', () => {
    const userId='11111111-1111-4111-8111-111111111111';
    const token=signUserSession(userId);
    const current=new NextRequest('https://mood.diegodella.ar',{headers:{cookie:`gp_session=another-app; ${USER_SESSION_COOKIE}=${token}`}});
    expect(getSessionUserId(current)).toBe(userId);
    const legacy=new NextRequest('https://mood.diegodella.ar',{headers:{cookie:`gp_session=${token}`}});
    expect(getSessionUserId(legacy)).toBe(userId);
  });

  it('rejects tampered tokens', () => {
    const token = signUserSession('11111111-1111-4111-8111-111111111111');
    expect(verifyUserSession(token.slice(0, -1) + (token.endsWith('0') ? '1' : '0'))).toBeNull();
    expect(verifyUserSession('not-a-token')).toBeNull();
    expect(verifyUserSession(null)).toBeNull();
  });

  it('rejects expired sessions and future timestamps', () => {
    const id = '11111111-1111-4111-8111-111111111111';
    expect(verifyUserSession(signUserSession(id, Date.now() - 401 * 86400000))).toBeNull();
    expect(verifyUserSession(signUserSession(id, Date.now() + 60000))).toBeNull();
  });
});

describe('admin session tokens', () => {
  const previous = process.env.SESSION_SECRET;

  beforeEach(() => {
    process.env.SESSION_SECRET = 'b'.repeat(32);
  });

  afterEach(() => {
    process.env.SESSION_SECRET = previous;
  });

  it('accepts a fresh admin session', () => {
    expect(verifyAdminSession(signAdminSession())).toBe(true);
  });

  it('rejects expired admin sessions', () => {
    const token = signAdminSession(Date.now() - 9 * 60 * 60 * 1000);
    expect(verifyAdminSession(token)).toBe(false);
  });
});
