import { MOODS, localDate } from '@/lib/journal';
import type { Checkin } from '@/lib/checkins';

export function PulseInsights({entries,timezone}:{entries:Checkin[];timezone:string}) {
  const today=localDate(new Date(),timezone);
  const days=Array.from({length:7},(_,i)=>{
    const date=new Date(`${today}T12:00:00Z`);date.setUTCDate(date.getUTCDate()-6+i);
    return date.toISOString().slice(0,10);
  });
  const week=entries.filter(e=>days.includes(e.day));
  const counts=MOODS.map(m=>({...m,count:week.filter(e=>e.mood===m.id).length}));
  const slices=counts.map((m,index)=>{
    const start=counts.slice(0,index).reduce((sum,item)=>sum+item.count,0)/Math.max(week.length,1)*100;
    return `${m.color} ${start}% ${start+m.count/Math.max(week.length,1)*100}%`;
  });
  return <section className="pulse-insights">
    <article className="insight-card"><p className="eyebrow">ÚLTIMOS 7 DÍAS</p><h2>Tu semana, en modo mix.</h2><p>No sos un solo mood. Acá entran todos.</p>
      <div className="mix-content"><div className="mood-donut" role="img" aria-label={`${week.length} check-ins en los últimos siete días`} style={{background:week.length?`conic-gradient(${slices.join(',')})`:'#eeece5'}}><div><strong>{week.length}</strong><span>check-ins</span></div></div>
      <ul className="mix-legend">{counts.map(m=><li key={m.id}><span><i style={{background:m.color}}/>{m.label}</span><strong>{m.count}</strong></li>)}</ul></div>
    </article>
    <article className="insight-card"><p className="eyebrow">TU RITMO</p><h2>Así venís jugando.</h2><p>Cada punto es una vez que te sumaste.</p><div className="activity-week">{days.map(day=>{const count=week.filter(e=>e.day===day).length;return <div key={day}><div className="activity-dots" aria-label={`${day}: ${count} check-ins`}>{[2,1,0].map(i=><i key={i} className={count>i?'filled':''}/>)}</div><span>{new Intl.DateTimeFormat('es',{weekday:'short',timeZone:'UTC'}).format(new Date(`${day}T12:00:00Z`))}</span></div>;})}</div>
      <div className="insight-caption">{week.length?`${new Set(week.map(e=>e.day)).size} de 7 días con tu chispa. La próxima ronda te espera.`:'Tu primera ronda estrena este gráfico. ¿Vamos?'}</div>
    </article>
  </section>;
}
