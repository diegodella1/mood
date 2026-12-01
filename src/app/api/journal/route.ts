import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { entrySchema } from '@/lib/journal';
import { journalError, limitJournal } from '@/lib/journal-server';

const fields = 'id, mood, note, created_at, share_token';

export async function GET(request: NextRequest) {
  const session = requireUser(request);
  if (!session.ok) return session.response;
  const cursor = request.nextUrl.searchParams.get('before');
  const [before, beforeId] = cursor?.split('|') ?? [];
  if (cursor && (!z.string().datetime({ offset: true }).safeParse(before).success || !z.string().uuid().safeParse(beforeId).success)) {
    return NextResponse.json({ error: 'Fecha inválida.' }, { status: 400 });
  }
  let query = supabaseAdmin.from('journal_entries').select(fields)
    .eq('user_id', session.userId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(101);
  if (cursor) query = query.or(`created_at.lt.${before},and(created_at.eq.${before},id.lt.${beforeId})`);
  const [{ data, error }, weekly] = await Promise.all([
    query, cursor ? Promise.resolve({ data: [], error: null }) : supabaseAdmin.rpc('journal_week', { p_user_id: session.userId }),
  ]);
  if (error || weekly.error) return journalError();
  const entries = (data ?? []).slice(0, 100);
  return NextResponse.json({ entries, weekly: weekly.data, next: data && data.length > 100 ? `${entries.at(-1)!.created_at}|${entries.at(-1)!.id}` : null });
}

export async function POST(request: NextRequest) {
  const session = requireUser(request);
  if (!session.ok) return session.response;
  const limited = await limitJournal(request, 'entry', session.userId);
  if (limited) return limited;
  const parsed = entrySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Elegí una emoción y una nota de hasta 1000 caracteres.' }, { status: 400 });
  const { data, error } = await supabaseAdmin.from('journal_entries')
    .insert({ ...parsed.data, user_id: session.userId }).select(fields).single();
  if (error?.code === '23505') {
    // Retrying a timed-out save must not create a second entry or overwrite a note.
    const existing = await supabaseAdmin.from('journal_entries').select(fields)
      .eq('id', parsed.data.id).eq('user_id', session.userId).maybeSingle();
    if (existing.data) return NextResponse.json({ entry: existing.data });
    return NextResponse.json({ error: 'No se pudo guardar ese registro.' }, { status: 409 });
  }
  if (error) return journalError();
  return NextResponse.json({ entry: data }, { status: 201 });
}

export async function PATCH(request: NextRequest) {
  const session = requireUser(request);
  if (!session.ok) return session.response;
  const limited = await limitJournal(request, 'share', session.userId);
  if (limited) return limited;
  const parsed = z.object({ id: z.string().uuid(), shared: z.boolean() }).strict()
    .safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
  const { data, error } = await supabaseAdmin.from('journal_entries')
    .update({ share_token: parsed.data.shared ? randomBytes(24).toString('hex') : null })
    .eq('id', parsed.data.id).eq('user_id', session.userId).select(fields).maybeSingle();
  if (error) return journalError();
  if (!data) return NextResponse.json({ error: 'Registro no encontrado.' }, { status: 404 });
  return NextResponse.json({ entry: data });
}

export async function DELETE(request: NextRequest) {
  const session = requireUser(request);
  if (!session.ok) return session.response;
  const id = request.nextUrl.searchParams.get('id');
  if (!z.string().uuid().safeParse(id).success) return NextResponse.json({ error: 'Registro inválido.' }, { status: 400 });
  const { data, error } = await supabaseAdmin.from('journal_entries').delete()
    .eq('id', id).eq('user_id', session.userId).select('id').maybeSingle();
  if (error) return journalError();
  if (!data) return NextResponse.json({ error: 'Registro no encontrado.' }, { status: 404 });
  return NextResponse.json({ success: true });
}
