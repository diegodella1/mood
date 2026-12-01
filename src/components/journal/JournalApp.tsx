'use client';

import { useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { useUser } from '@/providers/UserProvider';
import { MOODS, moodFor, localDate, summarizeGroups, type JournalEntry, type WeekGroup } from '@/lib/journal';
import { Shell } from './Shell';

interface EntriesResponse { entries: JournalEntry[]; weekly: WeekGroup[]; next: string | null }
async function fetchEntries(url: string): Promise<EntriesResponse> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('No pudimos cargar tu diario. Tus registros siguen guardados.');
  return response.json();
}

export function JournalApp({ view }: { view: 'today' | 'history' }) {
  const { user, isLoading, error: userError, refreshUser } = useUser();
  const { data, error, mutate } = useSWR(user ? '/api/journal' : null, fetchEntries, { revalidateOnFocus: true });
  const [mood, setMood] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [saveError, setSaveError] = useState('');
  const [extra, setExtra] = useState<JournalEntry[]>([]);
  const [cursor, setCursor] = useState<string | null | undefined>(undefined);
  const [filter, setFilter] = useState('all');
  const pendingId = useRef<string | null>(null);
  const submitting = useRef(false);
  const timezone = user?.timezone ?? 'America/Argentina/Buenos_Aires';
  const entries = data?.entries ?? [];
  const today = localDate(new Date(), timezone);
  const summary = summarizeGroups(data?.weekly ?? [], timezone);
  const dateLabel = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: timezone }).format(new Date());
  const allEntries = [...new Map([...entries, ...extra].map((entry) => [entry.id, entry])).values()];
  const visible = (view === 'today' ? entries.filter((entry) => localDate(entry.created_at, timezone) === today) : allEntries)
    .filter((entry) => filter === 'all' || entry.mood === filter);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!mood || submitting.current) return;
    submitting.current = true;
    setBusy(true); setSaveError(''); setMessage('');
    pendingId.current ??= crypto.randomUUID();
    try {
      const response = await fetch('/api/journal', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: pendingId.current, mood, note }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      pendingId.current = null;
      setMood(''); setNote(''); setMessage('¡Guardado! Esta nota queda solo para vos.');
      await mutate();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'No pudimos guardar. Tu nota sigue acá para reintentar.');
    } finally { submitting.current = false; setBusy(false); }
  }

  async function loadMore() {
    const next = cursor === undefined ? data?.next : cursor;
    if (!next || busy) return;
    setBusy(true);
    try { const page = await fetchEntries(`/api/journal?before=${encodeURIComponent(next)}`); setExtra((old) => [...old, ...page.entries]); setCursor(page.next); }
    catch { setSaveError('No pudimos cargar más registros. Intentá de nuevo.'); }
    finally { setBusy(false); }
  }

  return <Shell>
    <section className="journal-intro">
      <p className="eyebrow">{view === 'today' ? dateLabel : 'TUS NOTAS PRIVADAS'}</p>
      <h1>{view === 'today' ? <>Detrás del <em>mood.</em></> : <>Tus moods.<br /><em>Con contexto.</em></>}</h1>
      <p className="intro-copy">{view === 'today' ? 'Una anécdota, una idea, eso que pasó. Acá lo guardás solo para vos.' : 'Lo que fuiste anotando, a un toque de distancia.'}</p>
      <div className="intro-art" aria-hidden="true"><div className="sun-orbit"><span>✳</span></div><span className="art-label">fuera del mapa</span></div>
    </section>
    {userError || error ? <div className="notice error" role="alert"><p>{userError || error.message}</p><button className="text-button" disabled={isLoading} onClick={() => { void (userError ? refreshUser() : mutate()); }}>Volver a intentar</button></div> : null}
    {isLoading || (user && !data && !error) ? <div className="journal-loading" role="status">Preparando tu espacio…</div> : null}
    {!userError && user && data ? <div className="journal-grid">
      <div className="journal-main">
        {view === 'today' ? <form className="entry-form paper" onSubmit={save}>
          <div className="section-top"><h2>Este momento</h2><span className="private-label">◌ Solo para vos</span></div>
          <fieldset disabled={busy}><legend>Elegí lo que más se acerca a cómo te sentís.</legend>
            <div className="mood-options">{MOODS.map((item) => <label key={item.id} className={`mood-option ${mood === item.id ? 'selected' : ''}`} style={{ '--mood-color': item.color } as CSSProperties}>
              <input type="radio" name="mood" value={item.id} checked={mood === item.id} onChange={() => { setMood(item.id); pendingId.current = null; setMessage(''); }} required />
              <span className="mood-emoji" aria-hidden="true">{item.emoji}</span><span>{item.label}</span>
            </label>)}</div>
          </fieldset>
          <label className="note-label" htmlFor="note">¿Qué hay detrás? <span>Opcional y privado</span></label>
          <textarea id="note" value={note} onChange={(e) => { setNote(e.target.value); pendingId.current = null; }} maxLength={1000} disabled={busy} placeholder="Algo que pasó, algo que necesitás, algo que querés recordar…" rows={3} />
          <div className="form-bottom"><span className="muted">{note.length}/1000 · No se comparte</span><button className="primary-button" disabled={!mood || busy}>{busy ? 'Guardando…' : 'Guardar mi momento'} <span aria-hidden="true">↗</span></button></div>
          {message ? <p className="notice success" role="status">{message}</p> : null}
          {saveError ? <p className="notice error" role="alert">{saveError}</p> : null}
        </form> : null}
        <section className="entries-section">
          <div className="section-top"><h2>{view === 'today' ? 'Tu día, hasta ahora' : 'Tu historial'}</h2>{view === 'today' ? <Link href="/history" className="text-link">Ver mi semana ↗</Link> : <label className="filter-label">Emoción <select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">Todas</option>{MOODS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}</select></label>}</div>
          {visible.length ? <div className="entries-list">{visible.map((entry) => <EntryCard key={entry.id} entry={entry} timezone={timezone} onChanged={async () => { setExtra([]); setCursor(undefined); await mutate(); }} />)}</div> : <div className="empty-state"><span aria-hidden="true">〰</span><h3>{filter !== 'all' ? 'Sin registros con esta emoción' : 'Todavía no hay notas por acá.'}</h3><p>{view === 'today' ? 'Podés empezar con una emoción y sumar el contexto después.' : 'Cada momento que guardes va a aparecer acá.'}</p>{view === 'history' && filter === 'all' ? <Link className="text-link" href="/journal">Registrar cómo estoy ↗</Link> : null}</div>}
          {view === 'history' && (cursor === undefined ? data.next : cursor) ? <button className="secondary-button" disabled={busy} onClick={loadMore}>{busy ? 'Cargando…' : 'Ver registros anteriores'}</button> : null}
          {view === 'history' && saveError ? <p role="alert" className="notice error">{saveError}</p> : null}
        </section>
      </div>
      <aside className="journal-aside">
        <section className="week-card"><p className="eyebrow">TU SEMANA EN NOTAS</p><h2>Tu última semana</h2><p className="week-number">{summary.activeDays}<span> / 7 días con registros</span></p>
          <div className="week-dots" aria-label="Últimos siete días">{summary.days.map((day) => {
            const latest = summary.latestByDay[day];
            return <div key={day}><span className={`day-dot ${latest ? 'filled' : ''}`} title={`${day}: ${latest ? moodFor(latest).label : 'Sin registros'}`} style={latest ? { background: moodFor(latest).color } : undefined}>{latest ? moodFor(latest).emoji : '·'}</span><span>{new Intl.DateTimeFormat('es', { weekday: 'narrow', timeZone: 'UTC' }).format(new Date(`${day}T12:00:00Z`))}</span></div>;
          })}</div>
          {summary.total ? <><p className="week-insight">{summary.frequent.length === 1 ? <>Apareció más: <strong>{summary.frequent[0].label.toLowerCase()}</strong>.</> : 'Tu semana tuvo distintas emociones. Todas tienen lugar.'}</p><div className="mood-distribution">{summary.counts.filter((m) => m.count).map((m) => <div key={m.id}><span>{m.emoji} {m.label}</span><strong>{m.count}</strong></div>)}</div><p className="muted">{summary.total} registros. Así se reparten tus notas de la semana.</p></> : <p className="week-insight">Con tus primeros registros, vas a empezar a ver tu semana acá.</p>}
        </section>
        <section className="gentle-card"><span aria-hidden="true">✦</span><h3>¿Y afuera qué onda?</h3><p>Volvé a Ciudad para explorar el mapa. Estas notas no se publican ahí.</p></section>
        <Link className="recovery-reminder" href="/settings">Guardá tu clave para recuperar tu diario en otro dispositivo. <span aria-hidden="true">↗</span></Link>
      </aside>
    </div> : null}
  </Shell>;
}

function EntryCard({ entry, timezone, onChanged }: { entry: JournalEntry; timezone: string; onChanged: () => Promise<void> }) {
  const mood = moodFor(entry.mood);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<'share' | 'delete' | null>(null);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const url = entry.share_token ? `${window.location.origin}/s/${entry.share_token}` : null;
  async function change(action: 'share' | 'revoke' | 'delete') {
    setBusy(true); setError('');
    try {
      const response = await fetch(action === 'delete' ? `/api/journal?id=${entry.id}` : '/api/journal', {
        method: action === 'delete' ? 'DELETE' : 'PATCH', headers: { 'Content-Type': 'application/json' },
        ...(action !== 'delete' ? { body: JSON.stringify({ id: entry.id, shared: action === 'share' }) } : {}),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setConfirm(null); await onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : 'No pudimos completar el cambio.'); }
    finally { setBusy(false); }
  }
  return <article className="entry-card"><div className="entry-icon" style={{ background: mood.color }} aria-hidden="true">{mood.emoji}</div><div className="entry-content"><div className="entry-heading"><h3>{mood.label}</h3><time dateTime={entry.created_at}>{new Intl.DateTimeFormat('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: timezone }).format(new Date(entry.created_at))}</time></div>
    {entry.note ? <p className="entry-note">{entry.note}</p> : <p className="muted">Un momento para vos.</p>}
    <div className="entry-actions"><span className="muted">{url ? 'Emoción compartida · Nota privada' : 'Privado'}</span><button disabled={busy} onClick={() => url ? void change('revoke') : setConfirm('share')}>{url ? 'Desactivar enlace' : 'Compartir emoción'}</button><button disabled={busy} onClick={() => setConfirm('delete')}>Borrar</button></div>
    {url ? <div className="share-url"><input aria-label="Enlace a tu emoción" readOnly value={url} onFocus={(e) => e.target.select()} /><button className="text-button" onClick={async () => { try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setError('Seleccioná el enlace para copiarlo.'); } }}>{copied ? 'Copiado' : 'Copiar'}</button></div> : null}
    {confirm ? <div className="inline-confirm"><p>{confirm === 'share' ? 'Se creará un enlace que cualquiera que lo tenga puede abrir. Solo muestra tu emoción; nunca tu nota, nombre ni historial.' : '¿Borrar este registro? No se puede deshacer. Su enlace compartido también dejará de funcionar.'}</p><button className="secondary-button" disabled={busy} onClick={() => change(confirm)}>{busy ? 'Procesando…' : confirm === 'share' ? 'Crear enlace' : 'Sí, borrar'}</button><button className="text-button" disabled={busy} onClick={() => setConfirm(null)}>Cancelar</button></div> : null}
    {error ? <p role="alert" className="notice error">{error}</p> : null}
  </div></article>;
}
