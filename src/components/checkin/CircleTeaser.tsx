'use client';
import Link from 'next/link';
import useSWR from 'swr';
import { useUser } from '@/providers/UserProvider';
import { readMoodData,type CircleState } from '@/lib/circles';
import { CircleMosaic } from './CircleMosaic';
export function CircleTeaser(){
 const {user}=useUser();
 const {data}=useSWR<CircleState>(user?'/api/circles':null,readMoodData,{refreshInterval:60000});
 if(!data?.enabled)return null;
 return <section className="circle-teaser"><p className="eyebrow">TU GENTE, SU PROPIA MEZCLA</p><h2>{data.circle?.name??'Algo para descubrir juntos.'}</h2>
 {data.circle?<>{data.circle.rounds[0]?<CircleMosaic round={data.circle.rounds[0]}/>:<p>La primera mezcla aparece después del cierre, con al menos tres aportantes.</p>}<p>{data.circle.mine?'Tu pieza de hoy ya está adentro.':'Tu pieza de hoy todavía falta.'} Cierre a las 00:00 · {data.circle.timezone}.</p></>:<p>Creá un círculo, invitá a tus amigos y armen un mosaico por día.</p>}
 <Link className="discover-button" href="/circles">{data.circle?'Abrir mi círculo ↗':'Crear mi círculo ↗'}</Link></section>;
}
