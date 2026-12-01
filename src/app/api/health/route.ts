import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';

export async function GET() {
  try {
    const { error } = await supabaseAdmin.from('journal_entries').select('id').limit(1);
    return NextResponse.json({ status: error ? 'unavailable' : 'ok' }, { status: error ? 503 : 200 });
  } catch {
    return NextResponse.json({ status: 'unavailable' }, { status: 503 });
  }
}
