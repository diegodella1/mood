'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { Shell } from '@/components/journal/Shell';
import { useUser } from '@/providers/UserProvider';
import { CITY_COORDINATES, getCityById } from '@/lib/cities-geo';
import { MOODS, moodFor, localDate } from '@/lib/journal';
import { achievements, pulseSlot, type CityGroup, type PersonalPulse } from '@/lib/checkins';
import { WorldMap } from './WorldMap';
import { PulseInsights } from './PulseInsights';
import { WeeklyPassport } from './WeeklyPassport';
import { CircleTeaser } from './CircleTeaser';
import { ContributionHistory } from './ContributionHistory';
import { readMoodData,sendMoodData,recordMoodEvent,type CircleState,type Follow } from '@/lib/circles';

async function getData(url:string) {
  const response=await fetch(url,{cache:'no-store'});
  if(!response.ok) throw new Error('No pudimos actualizar el pulso. Volvé a intentar.');
  return response.json();
}
const emptyProgress:PersonalPulse['progress']={total:0,days:0,cities:0,slots:0,recentDays:[],legacyPoints:0};
export function CheckinApp({view='today'}:{view?:'today'|'pulse'|'city'}) {
  const {user,error:userError,isLoading,refreshUser}=useUser();
  const {data:map,error:mapError,mutate:refreshMap}=useSWR<{groups:CityGroup[];updatedAt:string}>('/api/checkins',getData,{refreshInterval:60000,revalidateOnFocus:true});
  const {data:mine,error:mineError,mutate:refreshMine}=useSWR<PersonalPulse>(user?'/api/checkins?view=mine':null,getData);
  const [selectedOverride,setSelected]=useState('');
  const [city,setCity]=useState('');
  const [compare,setCompare]=useState('madrid');
  const [mood,setMood]=useState('');
  const [consent,setConsent]=useState(false);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [failure,setFailure]=useState('');
  const [editing,setEditing]=useState(false);
  const [toCircle,setToCircle]=useState(false);
  const {data:social,error:socialError,mutate:refreshCircle}=useSWR<CircleState>(user?'/api/circles':null,readMoodData,{refreshInterval:60000});
  const {data:following,error:followError,mutate:refreshFollow}=useSWR<{follow:Follow|null}>(user?'/api/followed-city':null,readMoodData);
  const circle=social?.circle;const follow=following?.follow;
  const selected=selectedOverride||follow?.city_id||'buenos-aires';
  const [previousTotal,setPreviousTotal]=useState<number|null>(null);
  const groups=map?.groups??[];
  const current=groups.filter(g=>g.period==='now');
  const total=current.reduce((n,g)=>n+Number(g.count),0);
  const cities=new Set(current.map(g=>g.city_id)).size;
  const progress=mine?.progress??emptyProgress;
  const timezone=user?.timezone??'America/Argentina/Buenos_Aires';
  const today=localDate(new Date(),timezone);
  const slot=pulseSlot(timezone);
  const currentCheckin=mine?.entries.find(e=>e.day===today&&e.slot===slot);
  const selectedCity=city||user?.cityId||'';
  const badges=achievements(progress);
  const showReward=Boolean(currentCheckin&&!editing);
  useEffect(()=>{if(user)recordMoodEvent('visit');},[user]);
  useEffect(()=>{if(user&&showReward&&view==='today')recordMoodEvent('reward');},[user,showReward,view]);
  const matches=currentCheckin?.public_map?current.filter(g=>g.city_id===currentCheckin?.city_id&&g.mood===currentCheckin?.mood).reduce((n,g)=>n+Number(g.count),0):0;
  const heading=view==='city'?'Tu ciudad tiene mood.':view==='pulse'?'Mirá todo lo que sumaste.':'¿Con qué mood arrancás?';
  useEffect(()=>{
    if(!map) return;
    try { const saved=JSON.parse(localStorage.getItem('mood-map-visit')||'null'); if(saved&&typeof saved.total==='number') setPreviousTotal(saved.total); localStorage.setItem('mood-map-visit',JSON.stringify({total,at:map.updatedAt})); } catch { /* Browsing does not require local storage. */ }
  // Compare with the previous visit, not with every polling response.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  },[Boolean(map)]);
  function explore(id:string) {setSelected(id);}
  async function followCity(visit:boolean) {
    setBusy(true);setFailure('');
    try {const result=await sendMoodData('/api/followed-city',{cityId:selected,visit});await refreshFollow(result,{revalidate:false});setMessage(result.follow?.completed?'¡Volviste a mirar! Misión completa.':visit?'Ya viste su pulso de hoy. Volvé otro día.':'Ciudad guardada. Volvé otro día para descubrir qué cambió.');}
    catch(err){setFailure((err as Error).message);}finally{setBusy(false);}
  }
  async function save() {
    if(busy) return;
    setBusy(true);setFailure('');setMessage('');
    try {
      const response=await fetch('/api/checkins',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...(consent?{cityId:selectedCity}:{}),mood,destinations:{map:consent,circle:toCircle}})});
      const result=await response.json(); if(!response.ok) throw new Error(result.error);
      setMessage('¡Tu pieza ya está adentro!');setEditing(false);
      if(consent)explore(selectedCity);
      await Promise.all([refreshMap(),refreshMine(),refreshCircle()]);
      setConsent(false);setToCircle(false);setMood('');
    } catch(err) {setFailure(err instanceof Error?err.message:'No pudimos conectar. Tu selección sigue acá.');}
    finally {setBusy(false);}
  }
  async function withdraw() {
    if(!currentCheckin||busy) return;
    setBusy(true);setFailure('');
    try { const response=await fetch(`/api/checkins?id=${currentCheckin.id}`,{method:'DELETE',headers:{'Content-Type':'application/json'}});if(!response.ok)throw new Error('No pudimos retirar el check-in.');await Promise.all([refreshMap(),refreshMine(),refreshCircle()]);setMessage('Aporte retirado de sus destinos.');setConsent(false);setToCircle(false);setEditing(false); }catch(err){setFailure((err as Error).message);}finally{setBusy(false);}
  }
  return <div className={`pulse-experience redesign-view-${view}`}><Shell>
    <section className="pulse-hero"><div><p className="eyebrow">{view==='today'?'UNA PIEZA TUYA. UNA MEZCLA NUEVA.':view==='city'?'BUSCÁ TU MOOD EN EL MAPA':'TU PASAPORTE MOOD'}</p><h1>{heading}</h1><p>{view==='today'?'Elegí cómo andás y dónde compartirlo. Después, descubrí qué se arma.':view==='city'?'Explorá, compará y encontrá coincidencias. El mapa se arma entre todos.':'Cada día suma una pieza. Tus descansos también tienen lugar.'}</p></div><Link href="/pulse" className="streak-chip">✦ {progress.days} {progress.days===1?'día participando':'días participando'}</Link></section>
    <div className="pulse-stats" aria-label="Actividad en las últimas 24 horas"><span className="live-label"><i/> PULSO · 24 H</span><span><strong>{map?total:'—'}</strong> {total===1?'participante':'participantes'}</span><span><strong>{map?cities:'—'}</strong> {cities===1?'ciudad activa':'ciudades activas'}</span><span className="return-copy">{previousTotal!==null&&previousTotal!==total?`${total-previousTotal>0?'+':''}${total-previousTotal} participantes respecto de tu última visita`:'El mundo cambia. Vos también.'}</span></div>
    {view==='pulse'&&isLoading?<p role="status">Preparando tu marcador…</p>:null}
    {view==='pulse'&&(userError||mineError)?<div className="pulse-alert" role="alert"><p>{userError||mineError.message}</p><button onClick={()=>void refreshUser()}>Volver a intentar</button></div>:null}
    {failure||socialError||followError?<p role="alert" className="pulse-alert">{failure||socialError?.message||followError?.message}</p>:null}
    {message?<p className="pulse-success" role="status">{message}</p>:null}
    {view!=='pulse'?<div className="pulse-main-grid">
      {view==='city'?<section className="pulse-map-section" aria-labelledby="map-title"><div className="pulse-section-title"><div><p className="eyebrow">EXPLORÁ EL PULSO</p><h2 id="map-title">Un mapa que siente.</h2></div><button className="pulse-text-button" onClick={()=>{void refreshMap();}}>Actualizar ↻</button></div>
        {mapError?<p className="pulse-alert" role="alert">{mapError.message}</p>:null}
        <WorldMap groups={groups} selected={selected} onSelect={explore}/>
        <div className="city-explorer"><label>Explorar ciudad<select aria-label="Explorar ciudad" value={selected} onChange={e=>explore(e.target.value)}>{CITY_COORDINATES.map(c=><option key={c.cityId} value={c.cityId}>{c.name} · {c.country}</option>)}</select></label><label>Comparar con<select aria-label="Comparar con" value={compare} onChange={e=>{setCompare(e.target.value);}}>{CITY_COORDINATES.filter(c=>c.cityId!==selected).map(c=><option key={c.cityId} value={c.cityId}>{c.name} · {c.country}</option>)}</select></label></div>
        <div className="city-comparison"><CityCard id={selected} groups={groups}/><CityCard id={compare===selected?(selected==='tokyo'?'madrid':'tokyo'):compare} groups={groups}/></div>
        <div className="follow-city"><h3>{follow?.city_id===selected?'Tu próxima visita tiene destino.':'¿Seguimos esta ciudad?'}</h3><p>Guardala y volvé a mirar otro día. La misión se completa cuando consultás su pulso de nuevo.</p><button className="secondary-button" disabled={busy||!user||!map||!!mapError} onClick={()=>void followCity(follow?.city_id===selected)}>{follow?.city_id===selected?'Ya miré su pulso de hoy':'Seguir esta ciudad'}</button></div>
        {map&&total===0?<p className="map-empty">El mapa está esperando sus primeras voces. Elegí tu ciudad y encendé el primer punto.</p>:null}
        <p className="pulse-footnote">Una persona, un voto: el mapa cuenta su último aporte público de las últimas 24 horas. No representa a toda la ciudad.</p>
      </section>:null}
      {view==='today'?<aside className="checkin-card" id="check-in"><p className="eyebrow">RONDA DE HOY</p><h2>Dejá tu pulso.</h2><span className="slot-label">{currentCheckin?'Tu pieza está guardada.':'Una emoción. Vos elegís con quién compartirla.'}</span>
        {userError?<div className="pulse-alert" role="alert"><p>{userError}</p><button disabled={isLoading} onClick={()=>void refreshUser()}>Volver a intentar</button></div>:null}
        {isLoading?<p role="status">Abriendo tu espacio…</p>:null}
        {showReward&&currentCheckin?<div className="checkin-reward"><div className="reward-piece" style={{background:moodFor(currentCheckin.mood).color}} aria-hidden="true">{moodFor(currentCheckin.mood).emoji}</div><h2>Así empieza tu mezcla.</h2><p>Hoy sumaste una pieza. Todas las emociones tienen lugar.</p><p>{currentCheckin.public_map?`En el mapa de ${getCityById(currentCheckin.city_id??'')?.name}.`:'Fuera del mapa público.'} {circle?.mine?.sourceId===currentCheckin.id?'También en la ronda de tu círculo.':''}</p>
        {matches>1?<p>{matches-1} {matches===2?'persona más comparte':'personas más comparten'} tu mood en esa ciudad.</p>:null}
        <Link className="discover-button" href={circle?.mine?'/circles':'/city'}>{circle?.mine?'Ver mi ronda ↗':'Descubrir el mapa ↗'}</Link><button className="pulse-text-button" onClick={()=>{setEditing(true);setMood(currentCheckin.mood);setConsent(false);setToCircle(false);}}>Cambiar mi aporte</button><button className="pulse-text-button" disabled={busy} onClick={()=>void withdraw()}>Retirar mi aporte</button></div>:<>
        <fieldset className="pulse-moods" disabled={busy||!user}><legend>¿Cuál te representa ahora?</legend>{MOODS.map(m=><label key={m.id} className={mood===m.id?'chosen':''}><input type="radio" name="checkin-mood" value={m.id} checked={mood===m.id} onChange={()=>setMood(m.id)}/><span aria-hidden="true">{m.emoji}</span>{m.label}</label>)}</fieldset>
        <details className="mood-help"><summary>¿En calma o sin energía?</summary><p>Podés sentir varias cosas a la vez. En calma puede ser tranquilidad; sin energía, cansancio. Elegí la que más se acerque ahora: no hay respuesta correcta.</p></details>
        <fieldset className="checkin-destinations" disabled={!user||busy}><legend>¿Dónde compartimos esta pieza?</legend>
        <label className="pulse-consent"><input type="checkbox" checked={consent} onChange={e=>setConsent(e.target.checked)}/><span>Sumar mi emoción y ciudad al mapa, sin nombre ni nota.</span></label>
        {social?.enabled&&circle?<label className="pulse-consent"><input type="checkbox" checked={toCircle} onChange={e=>setToCircle(e.target.checked)}/><span>Sumar mi mood a {circle.name}, solo para el círculo.</span></label>:social?.enabled?<Link className="pulse-text-button" href="/circles">Crear o unirme a un círculo →</Link>:null}</fieldset>
        {consent?<label className="checkin-city">Tu ciudad<select disabled={!user||busy} aria-label="Tu ciudad" value={selectedCity} onChange={e=>setCity(e.target.value)}><option value="">Elegí dónde estás</option>{CITY_COORDINATES.map(c=><option key={c.cityId} value={c.cityId}>{c.name} · {c.country}</option>)}</select></label>:null}
        {toCircle&&circle?<p className="pulse-footnote">Una pieza por ronda. Cierre a las 00:00 · {circle.timezone}. Se revela con tres aportantes; en grupos chicos podrían inferirse moods.</p>:null}
        {editing?<p className="pulse-footnote">Elegí nuevamente los destinos. Los que no marques se retiran del aporte actual; una ronda grupal ya cerrada no se reescribe.</p>:null}
        <button className="checkin-submit" disabled={!user||!mood||(!consent&&!toCircle)||(consent&&!selectedCity)||busy} onClick={()=>void save()}>{busy?'Armando tu pieza…':currentCheckin?'Actualizar mi aporte ↗':'Hacer check-in ↗'}</button>{editing?<button className="text-button" onClick={()=>setEditing(false)}>Cancelar</button>:null}</>}
        {mineError?<p role="alert">{mineError.message}</p>:null}
        <Link className="private-detour" href="/journal">¿Algo más que quieras anotar? <span>Nota privada, solo para vos ↗</span></Link>
      </aside>:null}
      {view==='today'?<CircleTeaser/>:null}
    </div>:null}
    {view==='pulse'?<PulseInsights entries={mine?.entries??[]} timezone={timezone}/>:null}
    {view!=='city'?<><WeeklyPassport pulse={mine} timezone={timezone}/><section className="pulse-missions"><p className="eyebrow">TU PRÓXIMO DESCUBRIMIENTO</p><h2>{follow?.completed?'Ya volviste con curiosidad.':'Una ciudad. Dos días. ¿Qué cambió?'}</h2><p>{follow?`Estás siguiendo ${getCityById(follow.city_id)?.name}. ${follow.completed?'Misión completa.':'Volvé otro día y consultá su pulso para completar la misión.'}`:'Elegí una ciudad y guardala. Volvé a mirar en otro día para completar tu misión.'}</p><Link href="/city" className="pulse-text-button">Ir a explorar ciudades ↗</Link></section></>:null}
    {view==='pulse'?<section className="badge-section"><div className="pulse-section-title"><div><p className="eyebrow">TU COLECCIÓN</p><h2>Logros para desbloquear</h2></div><span>{badges.filter(b=>b.unlocked).length}/{badges.length} desbloqueados</span></div><div className="pulse-badges">{badges.map(b=><div key={b.name} className={`pulse-badge ${b.unlocked?'unlocked':''}`}><span aria-hidden="true">{b.icon}</span><h3>{b.name}</h3><p>{b.detail}</p><small>{b.unlocked?'Desbloqueado ✓':'Por descubrir'}</small></div>)}</div></section>:null}
    {view==='pulse'?<><ContributionHistory/><p className="pulse-footnote">{progress.legacyPoints??0} puntos históricos conservados. Ahora sumás piezas por días distintos, no puntos por repetir visitas. Los logros históricos de horarios quedan guardados.</p><Link href="/settings" className="pulse-text-button">Guardá tu clave para llevarte el progreso ↗</Link><CircleTeaser/></>:null}
  </Shell></div>;
}
function CityCard({id,groups}:{id:string;groups:CityGroup[]}) {
  const city=getCityById(id);
  const rows=groups.filter(g=>g.city_id===id&&g.period==='now');
  const total=rows.reduce((n,g)=>n+Number(g.count),0);
  const before=groups.filter(g=>g.city_id===id&&g.period==='before').reduce((n,g)=>n+Number(g.count),0);
  const max=Math.max(0,...rows.map(g=>Number(g.count)));
  const top=rows.filter(g=>Number(g.count)===max);
  return <article className="city-pulse-card"><p className="eyebrow">{city?.country} · ÚLTIMAS 24 H</p><h3>{city?.name}</h3><p className="city-dominant">{total?(top.length===1?<>{moodFor(top[0].mood).emoji} {moodFor(top[0].mood).label}</>:'✦ Un mix de emociones'):'◌ Todavía sin pulso'}</p><p>{total} {total===1?'participante':'participantes'}{before>0?` · ${total-before>=0?'+':''}${total-before} vs. 24 h anteriores`:''}</p><div className="city-bars">{MOODS.map(m=>{const count=Number(rows.find(r=>r.mood===m.id)?.count??0);return <div key={m.id}><span>{m.emoji} {m.label}</span><i><b style={{width:`${total?count/total*100:0}%`,background:m.color}}/></i><small>{count}</small></div>;})}</div>{total>0&&total<5?<small className="small-sample">Son las primeras voces: todavía hay poca actividad.</small>:null}</article>;
}
