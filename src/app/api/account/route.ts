import { NextRequest, NextResponse } from 'next/server';
import { requireUser, USER_SESSION_COOKIE } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { journalError } from '@/lib/journal-server';

export async function DELETE(request: NextRequest) {
  const session = requireUser(request);
  if (!session.ok) return session.response;
  const body = await request.json().catch(() => null);
  if (body?.confirmation !== 'BORRAR') return NextResponse.json({ error: 'Falta confirmar el borrado.' }, { status: 400 });
  const { error } = await supabaseAdmin.from('users').delete().eq('id', session.userId);
  if (error) return journalError();
  const response = NextResponse.json({ success: true });
  response.cookies.set(USER_SESSION_COOKIE, '', { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 0 });
  return response;
}
