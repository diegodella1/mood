import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { hashKey, journalError, limitJournal } from '@/lib/journal-server';

export async function POST(request: NextRequest) {
  const session = requireUser(request);
  if (!session.ok) return session.response;
  const limited = await limitJournal(request, 'recovery-key', session.userId);
  if (limited) return limited;
  const key = randomBytes(32).toString('hex');
  const { error } = await supabaseAdmin.from('users').update({ recovery_key_hash: hashKey(key) }).eq('id', session.userId);
  if (error) return journalError();
  return NextResponse.json({ key });
}
