'use client';
import { useState } from 'react';
import { CITY_COORDINATES, getCityById } from '@/lib/cities-geo';
import { moodFor } from '@/lib/journal';
import type { CityGroup } from '@/lib/checkins';

const REGIONS = [{name:'Mundo',box:'0 0 1080 500'}, {name:'Sudamérica',box:'270 220 220 240'}, {name:'Norteamérica',box:'90 30 340 240'}, {name:'Europa',box:'495 65 170 140'}, {name:'Asia y Oceanía',box:'670 70 390 390'}];
export function WorldMap({groups,selected,onSelect}:{groups:CityGroup[];selected:string;onSelect:(city:string)=>void}) {
  const [region,setRegion]=useState(0);
  const current=groups.filter(g=>g.period==='now');
  return <div className="world-map">
    <div className="map-toolbar" aria-label="Región del mapa">{REGIONS.map((r,i)=><button type="button" key={r.name} aria-pressed={region===i} onClick={()=>setRegion(i)}>{r.name}</button>)}</div>
    <svg viewBox={REGIONS[region].box} role="group" aria-label="Mapa de emociones por ciudad" className="map-svg">
      <defs><pattern id="map-grid" width="90" height="90" patternUnits="userSpaceOnUse"><path d="M 90 0 L 0 0 0 90" fill="none" stroke="#6a5c88" strokeOpacity=".08"/></pattern></defs>
      <rect width="1080" height="540" fill="url(#map-grid)"/>
      <image href="/world-land.svg" width="1080" height="540"/>
      {CITY_COORDINATES.map(city=>{
        const rows=current.filter(g=>g.city_id===city.cityId);
        const total=rows.reduce((n,g)=>n+Number(g.count),0);
        const max=Math.max(0,...rows.map(g=>Number(g.count)));
        const top=rows.filter(g=>Number(g.count)===max);
        const mood=top.length===1?moodFor(top[0].mood):null;
        const active=selected===city.cityId;
        const scale=region===0?1:.55;
        return <g key={city.cityId} transform={`translate(${(city.lng+180)*3} ${(90-city.lat)*3})`} role="button" tabIndex={0} aria-label={`${city.name}: ${total} participantes en 24 horas`} aria-pressed={active} onClick={()=>onSelect(city.cityId)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(city.cityId);}}} className={`map-pin ${active?'selected':''}`}>
          <title>{`${city.name} · ${total?`${total} participantes`:'Sin check-ins todavía'}`}</title>
          <circle r={16*scale} fill="transparent"/>
          {active?<circle r={15*scale} fill="none" stroke="#6340eb" strokeWidth={2*scale}/>:null}
          <circle r={(total?9:4)*scale} fill={mood?.color??(total?'#c6cbeb':'#8d7eac')} opacity={total||active?1:.65}/>
          {total?<text textAnchor="middle" dominantBaseline="central" fontSize={12*scale}>{mood?.emoji??'✦'}</text>:null}
        </g>;
      })}
    </svg>
    <div className="map-caption"><span><i/> {getCityById(selected)?.name??'Elegí una ciudad'} · tocá los puntos para explorar</span><a href="https://www.naturalearthdata.com/about/" target="_blank" rel="noreferrer">Natural Earth</a></div>
  </div>;
}
