import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';
import { requireUser, applyUserSessionCookie, USER_SESSION_COOKIE } from '@/lib/session';

export async function GET(request: NextRequest) {
  const session = requireUser(request);
  if (!session.ok) return session.response;

  const { data: user, error } = await supabaseAdmin
    .from('users')
    .select('id, timezone, country_code, city_id, display_name, referral_code, created_at')
    .eq('id', session.userId)
    .single();

  if (error || !user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 });
  }

  const response = NextResponse.json(user);
  return request.cookies.has(USER_SESSION_COOKIE) ? response : applyUserSessionCookie(response, user.id);
}
