import {describe,it,expect} from 'vitest';
import {destinationSchema,circleActionSchema} from './circles';
import {weekDays,achievements} from './checkins';
describe('circle destinations',()=>{
 it('allows circle without city but requires explicit audience',()=>{
  expect(destinationSchema.safeParse({mood:'calm',destinations:{map:false,circle:true}}).success).toBe(true);
  expect(destinationSchema.safeParse({mood:'calm',destinations:{map:false,circle:false}}).success).toBe(false);
  expect(destinationSchema.safeParse({mood:'calm',destinations:{map:true,circle:true}}).success).toBe(false);
  expect(destinationSchema.safeParse({mood:'calm',cityId:'buenos-aires',destinations:{map:true,circle:true}}).success).toBe(true);
 });
 it('rejects forged ownership, invalid tokens and unknown destination fields',()=>{
  expect(circleActionSchema.safeParse({action:'join',token:'x'}).success).toBe(false);
  expect(circleActionSchema.safeParse({action:'create',name:'Amigos',userId:'other'}).success).toBe(false);
  expect(destinationSchema.safeParse({mood:'calm',destinations:{map:false,circle:true,circleId:'other'}}).success).toBe(false);
 });
 it('uses local Monday week across timezone and year boundaries',()=>{
  expect(weekDays('America/Argentina/Buenos_Aires',new Date('2026-01-05T01:00:00Z'))).toEqual(['2025-12-29','2025-12-30','2025-12-31','2026-01-01','2026-01-02','2026-01-03','2026-01-04']);
  expect(weekDays('UTC',new Date('2026-01-05T01:00:00Z'))[0]).toBe('2026-01-05');
 });
 it('keeps archived hours but never incentivizes new midnight check-ins',()=>{
  const progress={total:3,days:1,slots:3,cities:1,recentDays:[]};
  expect(achievements(progress).some(b=>b.name==='Todas tus horas')).toBe(false);
  expect(achievements({...progress,legacyHours:true}).find(b=>b.name==='Todas tus horas')?.unlocked).toBe(true);
 });
});
