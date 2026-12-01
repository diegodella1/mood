'use client';
import { weekDays, type PersonalPulse } from '@/lib/checkins';
import { moodFor } from '@/lib/journal';

export function WeeklyPassport({pulse,timezone}:{pulse?:PersonalPulse;timezone:string}) {
  const days=weekDays(timezone);
  const participated=new Set(pulse?.progress.recentDays??[]);
  const count=days.filter(day=>participated.has(day)).length;
  return <section className="weekly-passport"><p className="eyebrow">TU SEMANA, PIEZA A PIEZA</p>
    <h2>{count>=3?'Ya tiene tu sello.':'Tres días. Una mezcla tuya.'}</h2>
    <div className="week-pieces" aria-label={`${count} días participando esta semana`}>
      {days.map((day,index)=>{const entry=pulse?.entries.find(e=>e.day===day);const mood=entry?moodFor(entry.mood):null;
        return <div key={day} className={participated.has(day)?'week-piece filled':'week-piece'} style={mood?{background:mood.color}:undefined}>
          <span aria-hidden="true">{mood?.emoji??(participated.has(day)?'✦':'·')}</span><small>{['lun','mar','mié','jue','vie','sáb','dom'][index]}</small>
        </div>;
      })}
    </div>
    <p><strong>{Math.min(count,3)}/3 días</strong> · {count>=3?'¡Objetivo completo! Cada día extra suma una pieza.':'Elegí tus días. No tienen que ser seguidos.'}</p>
    <p className="muted">Todas las emociones cuentan igual. Varias visitas en un día forman una sola pieza.</p>
  </section>;
}
