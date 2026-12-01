'use client';
import { useState } from 'react';
import useSWR,{useSWRConfig} from 'swr';
import { useUser } from '@/providers/UserProvider';
import { readMoodData,sendMoodData } from '@/lib/circles';
import { moodFor } from '@/lib/journal';
import type { Checkin } from '@/lib/checkins';
export function ContributionHistory(){
 const {user}=useUser();const {mutate}=useSWRConfig();
 const [cursor,setCursor]=useState<string|null>(null);const [failure,setFailure]=useState('');const [busy,setBusy]=useState(false);
 const {data,error,mutate:refresh}=useSWR<{entries:Checkin[];next:string|null}>(user?`/api/checkins?view=export${cursor?`&after=${cursor}`:''}`:null,readMoodData);
 async function remove(id:string){setBusy(true);setFailure('');try{await sendMoodData(`/api/checkins?id=${id}`,{},'DELETE');await Promise.all([refresh(),mutate('/api/checkins?view=mine'),mutate('/api/checkins'),mutate('/api/circles')]);}catch(err){setFailure((err as Error).message);}finally{setBusy(false);}}
 return <details className="contribution-history"><summary>Mis aportes y dónde retirarlos</summary><p className="pulse-footnote">Retirar elimina el registro personal y sus aportes vinculados al mapa o círculo. Los mosaicos y el progreso pueden cambiar.</p>{error||failure?<p role="alert">{failure||error?.message}</p>:null}<ul>{data?.entries.map(e=><li key={e.id}><span>{moodFor(e.mood).emoji} {moodFor(e.mood).label} · {e.day}<br/><small>{e.public_map?'Con aporte público al mapa':'Fuera del mapa público'}</small></span><button className="pulse-text-button" disabled={busy} onClick={()=>void remove(e.id)}>Retirar aporte</button></li>)}</ul>{data?.entries.length===0?<p>Todavía no hay aportes guardados.</p>:null}{data?.next?<button className="secondary-button" onClick={()=>setCursor(data.next)}>Ver más aportes</button>:null}{cursor?<button className="text-button" onClick={()=>setCursor(null)}>Volver al inicio</button>:null}</details>;
}
