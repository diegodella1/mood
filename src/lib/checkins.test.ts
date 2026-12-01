import { describe, expect, it } from 'vitest';
import { achievements, checkinSchema, pulseSlot, streakDays } from './checkins';
describe('check-in rules',()=>{
  it('requires explicit consent and a real catalog city, rejects identities and private notes',()=>{
    const valid={cityId:'buenos-aires',mood:'calm',consent:true};
    expect(checkinSchema.safeParse(valid).success).toBe(true);
    for(const extra of [{consent:false},{cityId:'invented-city'},{userId:'someone'},{note:'private'}]) expect(checkinSchema.safeParse({...valid,...extra}).success).toBe(false);
  });
  it('uses local time at slot boundaries',()=>{
    expect(pulseSlot('America/Argentina/Buenos_Aires',new Date('2026-10-28T10:59:00Z'))).toBe(0);
    expect(pulseSlot('America/Argentina/Buenos_Aires',new Date('2026-10-28T11:00:00Z'))).toBe(1);
    expect(pulseSlot('UTC',new Date('2026-10-28T16:00:00Z'))).toBe(2);
    expect(pulseSlot('UTC',new Date('2026-10-28T00:00:00Z'))).toBe(0);
  });
  it('preserves yesterday streak before today check-in and stops at gaps',()=>{
    const now=new Date('2026-10-28T15:00:00Z');
    expect(streakDays(['2026-10-27','2026-10-26'],'UTC',now)).toBe(2);
    expect(streakDays(['2026-10-28','2026-10-27','2026-10-25'],'UTC',now)).toBe(2);
    expect(streakDays(['2026-10-26'],'UTC',now)).toBe(0);
  });
  it('awards participation days, not repeated requests',()=>{
    const badges=achievements({total:30,days:2,slots:2,cities:1,recentDays:[]});
    expect(badges.filter(b=>b.unlocked).map(b=>b.name)).toEqual(['Primera chispa']);
  });
});
