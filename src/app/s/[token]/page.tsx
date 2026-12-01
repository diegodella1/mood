import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { supabaseAdmin } from '@/lib/supabase/server';
import { moodFor } from '@/lib/journal';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Un mood para vos', robots: { index: false, follow: false }, openGraph: { title: 'Un mood para vos en Mood', description: 'Alguien eligió compartir cómo se siente.' } };

export default async function SharedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9]{48}$/.test(token)) notFound();
  const { data, error } = await supabaseAdmin.from('journal_entries').select('mood').eq('share_token', token).maybeSingle();
  if (error) throw new Error('No pudimos cargar este momento.');
  if (!data) notFound();
  const mood = moodFor(data.mood);
  return <main className="shared-page"><Link className="mood-logo" href="/">✳ mood.</Link><div className="shared-card"><p className="eyebrow">TE COMPARTIERON UN MOOD</p><span className="shared-emoji" aria-hidden="true">{mood.emoji}</span><h1>{mood.label}</h1><p>A alguien le pintó este mood y quiso compartirlo con vos. ¿Vos en cuál andás?</p><p className="muted">Este enlace muestra solo una emoción. El resto del diario es privado.</p><Link href="/" className="primary-button">Dejar mi pulso ↗</Link></div></main>;
}
