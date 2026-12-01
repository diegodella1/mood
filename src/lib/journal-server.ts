import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';
import { getClientIp } from '@/lib/session';

export function hashKey(key: string) {
  return createHash('sha256').update(key).digest('hex');
}

export async function limitJournal(request: NextRequest, action: string, userId?: string) {
  const key = hashKey(`${action}:${userId ?? getClientIp(request)}`);
  const { data, error } = await supabaseAdmin.rpc('journal_rate_limit', {
    p_key: key, p_max: action === 'restore' ? 5 : 30, p_seconds: 60,
  });
  if (error) return NextResponse.json({ error: 'No pudimos conectar. Intentá de nuevo.' }, { status: 503 });
  if (!data) return NextResponse.json({ error: 'Esperá un minuto antes de volver a intentar.' }, {
    status: 429, headers: { 'Retry-After': '60' },
  });
  return null;
}

export function journalError() {
  return NextResponse.json({ error: 'No pudimos guardar el cambio. Intentá de nuevo.' }, { status: 503 });
}
