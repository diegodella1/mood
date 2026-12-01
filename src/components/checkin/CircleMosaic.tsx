import { moodFor } from '@/lib/journal';
import type { CircleRound } from '@/lib/circles';
export function CircleMosaic({round}:{round:CircleRound}){
  return <article className="circle-round"><p className="eyebrow">RONDA · {round.day}</p>
    {round.revealed?<><h3>Así se mezcló el día.</h3><div className="circle-mosaic" aria-label="Moods agregados del círculo">{round.counts.map(row=><div key={row.mood} style={{background:moodFor(row.mood).color}}><span aria-hidden="true">{moodFor(row.mood).emoji}</span><strong>{row.count}</strong><small>{moodFor(row.mood).label}</small></div>)}</div></>:<><h3>Esta mezcla quedó por descubrir.</h3><p>No alcanzamos tres aportantes. Sus moods quedan sin revelar. Hoy hay otra ronda.</p></>}
  </article>;
}
