'use client';
import { useEffect,useState } from 'react';
import Link from 'next/link';
import useSWR from 'swr';
import { Shell } from '@/components/journal/Shell';
import { useUser } from '@/providers/UserProvider';
import { readMoodData,sendMoodData,recordMoodEvent,type CircleState } from '@/lib/circles';
import { CircleMosaic } from './CircleMosaic';

export function CirclesApp(){
 const {user,error:userError,refreshUser}=useUser();
 const {data,error,mutate}=useSWR<CircleState>(user?'/api/circles':null,readMoodData,{refreshInterval:60000});
 const [name,setName]=useState('');const [invite,setInvite]=useState('');const [link,setLink]=useState('');
 const [busy,setBusy]=useState(false);const [failure,setFailure]=useState('');const [message,setMessage]=useState('');const [confirm,setConfirm]=useState(false);
 useEffect(()=>{const token=new URLSearchParams(window.location.hash.slice(1)).get('invite');if(token){setInvite(token);window.history.replaceState(null,'','/circles');}},[]);
 const circle=data?.circle;
 const latest=circle?.rounds.find(r=>r.revealed)?.day;
 useEffect(()=>{if(user&&latest)recordMoodEvent('reveal');},[user,latest]);
 async function action(body:unknown){
   setBusy(true);setFailure('');setMessage('');
   try{const result=await sendMoodData('/api/circles',body);await mutate({enabled:true,circle:result.circle},{revalidate:false});setConfirm(false);
     if(result.token){setLink(`${window.location.origin}/circles#invite=${result.token}`);setMessage('Este enlace reemplaza al anterior. Copialo para invitar.');}
     else{setLink('');setInvite('');setMessage(result.circle?'¡Ya sos parte de la mezcla!':'Listo. Podés empezar otra mezcla cuando quieras.');}
   }catch(err){setFailure((err as Error).message);}finally{setBusy(false);}
 }
 function tokenFrom(value:string){const match=value.match(/(?:invite=)?([a-f0-9]{64})(?:$|&)/);return match?.[1]??value.trim();}
 return <div className="pulse-experience"><Shell><section className="pulse-hero"><div><p className="eyebrow">CÍRCULOS MOOD</p><h1>Tu gente. Otra mezcla.</h1><p>Una pieza por persona. Una sorpresa compartida al cerrar el día.</p></div></section>
 {userError||error||failure?<div className="pulse-alert" role="alert"><p>{failure||userError||error?.message}</p><button onClick={()=>{void refreshUser();void mutate();}}>Volver a intentar</button></div>:null}
 {message?<p role="status" className="pulse-success">{message}</p>:null}
 {!data&&!error&&!userError?<p role="status">Preparando tu círculo…</p>:null}
 {data&&!data.enabled?<section className="circle-panel"><h2>Estamos preparando la próxima ronda.</h2><p>Círculos está en mantenimiento. Tus aportes siguen guardados.</p></section>:null}
 {data?.enabled&&!circle?<div className="circle-grid"><section className="circle-panel"><p className="eyebrow">EMPEZÁ UNA MEZCLA</p><h2>¿Cómo se llama tu grupo?</h2><form onSubmit={e=>{e.preventDefault();void action({action:'create',name});}}><label htmlFor="circle-name">Nombre del círculo</label><input id="circle-name" maxLength={40} required value={name} onChange={e=>setName(e.target.value)} placeholder="Los del café"/><p>Hasta doce integrantes. Cierre a las 00:00 en {user?.timezone}. Esa zona horaria queda fija.</p><button className="checkin-submit" disabled={busy||!name.trim()}>Crear círculo ↗</button></form></section>
 <section className="circle-panel"><p className="eyebrow">¿TE INVITARON?</p><h2>Sumate a su ronda.</h2><form onSubmit={e=>{e.preventDefault();void action({action:'join',token:tokenFrom(invite)});}}><label htmlFor="circle-invite">Enlace de invitación</label><input id="circle-invite" value={invite} onChange={e=>setInvite(e.target.value)} autoComplete="off" required/><p>Al entrar, podrás ver las últimas siete rondas del grupo. Entrar no publica tu mood: vos elegís cuándo aportar.</p><button className="checkin-submit" disabled={busy||!invite}>Confirmar y entrar ↗</button></form></section></div>:null}
 {data?.enabled&&circle?<><div className="circle-grid"><section className="circle-panel"><p className="eyebrow">{circle.members}/12 INTEGRANTES</p><h2>{circle.name}</h2><p>La ronda de {circle.day} cierra a las 00:00 · {circle.timezone}.</p><p>En tu horario: {new Date(circle.closesAt).toLocaleString('es-AR',{timeZone:user?.timezone,dateStyle:'short',timeStyle:'short',hourCycle:'h23'})}.</p><p>{circle.mine?'Tu pieza ya está adentro. Podés cambiarla hasta el cierre.':'¿Con qué mood te sumás hoy?'}</p><Link className="discover-button" href="/">{circle.mine?'Actualizar mi aporte ↗':'Dejar mi pieza ↗'}</Link>
 {circle.mine?<button className="pulse-text-button" disabled={busy} onClick={async()=>{setBusy(true);setFailure('');try{await sendMoodData(`/api/checkins?id=${circle.mine!.sourceId}`,{},'DELETE');await mutate();setMessage('Aporte retirado de sus destinos.');}catch(err){setFailure((err as Error).message);}finally{setBusy(false);}}}>Retirar mi aporte de sus destinos</button>:null}
 </section><section className="circle-panel"><p className="eyebrow">PASÁ LA INVITACIÓN</p><h2>La próxima pieza puede ser suya.</h2>{circle.owner?<><p>El enlace permite entrar hasta completar doce lugares. Solo compartilo con tu gente.</p><button disabled={busy} className="secondary-button" onClick={()=>void action({action:'invite'})}>Crear nuevo enlace e invalidar el anterior</button>{link?<><label htmlFor="share-circle">Enlace para invitar</label><input id="share-circle" readOnly value={link} onFocus={e=>e.target.select()}/><button className="checkin-submit" onClick={async()=>{try{await navigator.clipboard.writeText(link);setMessage('¡Copiado! Mandalo a tu grupo.');}catch{setMessage('Seleccioná y copiá el enlace que aparece arriba.');}}}>Copiar invitación ↗</button></>:null}</>:<p>Pedile el enlace a quien creó el círculo para invitar a alguien más.</p>}
 {!confirm?<button className="pulse-text-button" onClick={()=>setConfirm(true)}>{circle.owner?'Cerrar mi círculo':'Salir del círculo'}</button>:<div className="inline-confirm"><p>{circle.owner?'Se cerrará el círculo y se eliminarán los aportes grupales de todos.':'Se eliminarán tus aportes al círculo. Los mosaicos pueden cambiar.'} Tus check-ins personales se conservan.</p><button className="danger-button" disabled={busy} onClick={()=>void action({action:circle.owner?'close':'leave'})}>Confirmar {circle.owner?'cierre':'salida'}</button><button className="text-button" onClick={()=>setConfirm(false)}>Cancelar</button></div>}</section></div>
 <section className="circle-history"><p className="eyebrow">ÚLTIMAS SIETE RONDAS</p><h2>Lo que armamos juntos.</h2>{circle.rounds.length?circle.rounds.map(round=><CircleMosaic key={round.day} round={round}/>):<p>El primer mosaico espera su cierre. Hace falta que al menos tres personas dejen su pieza.</p>}</section></>:null}
 <p className="pulse-footnote">Compartimos la mezcla, sin nombres, orden ni horarios individuales. Con menos de tres aportantes no se revela. En grupos pequeños igual podrían inferirse moods: participá solo si te resulta cómodo. Cada cuenta puede tener un círculo activo.</p>
 </Shell></div>;
}
