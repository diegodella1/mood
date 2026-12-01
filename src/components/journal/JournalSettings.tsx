'use client';

import { useState } from 'react';
import { Shell } from './Shell';
import { useUser } from '@/providers/UserProvider';
import type { JournalEntry } from '@/lib/journal';
import type { Checkin } from '@/lib/checkins';

function download(content: string, name: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a'); link.href = url; link.download = name; link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function JournalSettings() {
  const { user, error } = useUser();
  const [key, setKey] = useState('');
  const [restore, setRestore] = useState('');
  const [time, setTime] = useState('20:00');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const [confirmKey, setConfirmKey] = useState(false);
  const [deleteText, setDeleteText] = useState('');

  async function action(callback: () => Promise<void>) {
    setBusy(true); setMessage(''); setFailure('');
    try { await callback(); } catch (err) { setFailure(err instanceof Error ? err.message : 'No pudimos completar la operación.'); }
    finally { setBusy(false); }
  }
  async function request(url: string, body?: unknown, method = 'POST') {
    const response = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Intentá de nuevo.');
    return data;
  }
  function reminder() {
    const [hours, minutes] = time.split(':').map(Number);
    const next = new Date(); next.setHours(hours, minutes, 0, 0);
    if (next < new Date()) next.setDate(next.getDate() + 1);
    // Floating local time makes the calendar reminder follow the user's timezone.
    const stamp = `${next.getFullYear()}${String(next.getMonth() + 1).padStart(2, '0')}${String(next.getDate()).padStart(2, '0')}T${String(hours).padStart(2, '0')}${String(minutes).padStart(2, '0')}00`;
    const utc = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z/, 'Z');
    download(['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Mood//Recordatorio//ES', 'BEGIN:VEVENT',
      `UID:${crypto.randomUUID()}@mood.diegodella.ar`, `DTSTAMP:${utc}`, `DTSTART:${stamp}`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY',
      'SUMMARY:Tu próxima ronda en Mood', 'DESCRIPTION:Dejá tu pulso y descubrí qué cambió en tu ciudad.',
      'URL:https://mood.diegodella.ar', 'BEGIN:VALARM', 'TRIGGER:PT0M', 'ACTION:DISPLAY', 'DESCRIPTION:¿Con qué mood volvés hoy?',
      'END:VALARM', 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n'), 'mood-recordatorio.ics', 'text/calendar');
    setMessage('Importá el archivo en tu calendario. Podés cambiarlo o eliminarlo ahí cuando quieras.');
  }

  return <Shell><section className="journal-intro compact"><p className="eyebrow">A TU MANERA</p><h1>Mood, a tu manera.</h1><p className="intro-copy">Tu progreso, tus recordatorios y el control de lo que compartís.</p></section>
    <div className="settings-grid">
      <section className="paper settings-card"><p className="eyebrow">01 / TU PARTIDA SIGUE</p><h2>Llevá tu progreso con vos</h2><p>Tu cuenta se abre en este navegador. Una clave de recuperación te permite volver desde otro dispositivo o después de borrar las cookies.</p><p><strong>Quien tenga esa clave puede acceder a tu cuenta y tus notas privadas.</strong> Guardala en un gestor de contraseñas. Solo la mostramos al crearla.</p>
        {!confirmKey && !key ? <button className="primary-button" disabled={busy || !user} onClick={() => setConfirmKey(true)}>Crear clave de recuperación ↗</button> : null}
        {confirmKey ? <div className="inline-confirm"><p>Crear una clave nueva invalida la anterior. Guardá la nueva antes de salir.</p><button className="primary-button" disabled={busy} onClick={() => action(async () => { const result = await request('/api/account/recovery-key'); setKey(result.key); setConfirmKey(false); })}>{busy ? 'Creando…' : 'Crear nueva clave'}</button><button className="text-button" onClick={() => setConfirmKey(false)}>Cancelar</button></div> : null}
        {key ? <div className="recovery-key"><label htmlFor="recovery-key">Tu clave privada</label><textarea id="recovery-key" readOnly value={key} onFocus={(e) => e.target.select()} /><button className="secondary-button" onClick={() => download(`Clave privada de Mood\nNo la compartas: permite acceder a tu cuenta.\n\n${key}\n\nhttps://mood.diegodella.ar/settings\n`, 'mood-clave-privada.txt', 'text/plain')}>Descargar clave</button><button className="text-button" onClick={() => { setKey(''); setMessage('Clave ocultada. Conservá tu copia en un lugar seguro.'); }}>Ya la guardé</button></div> : null}
      </section>
      <section className="paper settings-card"><p className="eyebrow">02 / LA PRÓXIMA RONDA</p><h2>Agendá tu próximo check-in</h2><p>Elegí una hora para volver al mapa y agregala a tu calendario. Mood no activa notificaciones ni manda mensajes sin que lo elijas.</p><label htmlFor="reminder-time">Hora local</label><input type="time" id="reminder-time" value={time} onChange={(e) => setTime(e.target.value)} /><button className="secondary-button" disabled={!time} onClick={reminder}>Agregar a mi calendario ↗</button><p className="muted">Para dejar de recibirlo, eliminá el evento recurrente desde tu calendario.</p></section>
      <section className="paper settings-card"><p className="eyebrow">03 / VOLVÉ A TU PARTIDA</p><h2>Recuperar mi cuenta</h2><p>Usá la clave que guardaste. Se abrirá esa cuenta en este navegador; los registros actuales no se mezclan. Guardá su clave primero si querés volver a ellos.</p><form onSubmit={(event) => { event.preventDefault(); void action(async () => { await request('/api/account/restore', { key: restore.trim() }); window.location.assign('/'); }); }}><label htmlFor="restore-key">Clave de recuperación</label><input id="restore-key" type="password" autoComplete="off" spellCheck={false} value={restore} onChange={(e) => setRestore(e.target.value)} required minLength={64} maxLength={64} /><button className="secondary-button" disabled={busy || restore.trim().length !== 64}>{busy ? 'Abriendo…' : 'Recuperar mi progreso'}</button></form></section>
      <section className="paper settings-card"><p className="eyebrow">04 / TUS DATOS SON TUYOS</p><h2>Tus datos van con vos</h2><p>Descargá tus check-ins, notas privadas y aportes a círculos en un archivo JSON. El archivo contiene información personal: elegí dónde guardarlo.</p><button className="secondary-button" disabled={busy || !user} onClick={() => action(async () => {
          const entries: JournalEntry[] = []; let next: string | null = null;
          do {
            const response: Response = await fetch(`/api/journal${next ? `?before=${encodeURIComponent(next)}` : ''}`);
            if (!response.ok) throw new Error('No pudimos exportar tu diario.');
            const page: { entries: JournalEntry[]; next: string | null } = await response.json(); entries.push(...page.entries); next = page.next;
          } while (next);
          const checkins: Checkin[] = []; let after: string | null = null;
          do {
            const response: Response = await fetch(`/api/checkins?view=export${after ? `&after=${encodeURIComponent(after)}` : ''}`);
            if(!response.ok) throw new Error('No pudimos exportar tus check-ins.');
            const page: {entries:Checkin[];next:string|null}=await response.json();
            checkins.push(...page.entries); after=page.next;
          } while(after);
          const gameContributions: unknown[] = []; let gameOffset: number|null=0; let gameData: Record<string,unknown>={};
          do {
            const response:Response=await fetch(`/api/account/game-data?offset=${gameOffset}`);
            if(!response.ok)throw new Error('No pudimos exportar tus datos de juego.');
            const part=await response.json();gameData=part;gameContributions.push(...part.contributions);gameOffset=part.next;
          }while(gameOffset!==null);
          const game:Record<string,unknown>={...gameData,contributions:gameContributions};delete game.next;
          download(JSON.stringify({ game, app: 'Mood', exportedAt: new Date().toISOString(), timezone: user?.timezone, checkins, entries: entries.map(({ id, mood, note, created_at }) => ({ id, mood, note, created_at })) }, null, 2), 'mood-mi-diario.json', 'application/json');
          setMessage('¡Listo! Check-ins, notas y datos de juego exportados.');
        })}>{busy ? 'Preparando…' : 'Exportar mis datos ↗'}</button>
        <details className="delete-account"><summary>Borrar mi cuenta y mis datos</summary><p>Esto elimina permanentemente todos tus registros y enlaces compartidos. No se puede deshacer. Escribí BORRAR para confirmar.</p><input aria-label="Escribí BORRAR para confirmar" value={deleteText} onChange={(e) => setDeleteText(e.target.value)} /><button className="danger-button" disabled={busy || deleteText !== 'BORRAR'} onClick={() => action(async () => { await request('/api/account', { confirmation: 'BORRAR' }, 'DELETE'); window.location.assign('/'); })}>Borrar permanentemente</button></details>
      </section>
    </div>
    <div className="settings-status" aria-live="polite">{message ? <p className="notice success">{message}</p> : null}{failure || error ? <p className="notice error" role="alert">{failure || 'No pudimos conectar con tu cuenta. Podés intentar recuperar tu acceso.'}</p> : null}</div>
  </Shell>;
}
