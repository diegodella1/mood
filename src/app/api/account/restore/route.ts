import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { applyUserSessionCookie } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { hashKey, journalError, limitJournal } from '@/lib/journal-server';

export async function POST(request: NextRequest) {
  const limited = await limitJournal(request, 'restore');
  if (limited) return limited;
  const parsed = z.object({ key: z.string().trim().regex(/^[a-f0-9]{64}$/) }).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'La clave no es válida.' }, { status: 400 });
  const { data, error } = await supabaseAdmin.from('users').select('id').eq('recovery_key_hash', hashKey(parsed.data.key)).maybeSingle();
  if (error) return journalError();
  if (!data) return NextResponse.json({ error: 'La clave no es válida.' }, { status: 400 });
  return applyUserSessionCookie(NextResponse.json({ success: true }), data.id);
}
