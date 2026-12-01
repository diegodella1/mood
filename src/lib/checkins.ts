import { z } from 'zod';
import { isValidCityId } from './cities-geo';
import { entrySchema, localDate } from './journal';

export const checkinSchema = z.object({
  cityId: z.string().refine(isValidCityId, 'Elegí una ciudad de la lista.'),
  mood: entrySchema.shape.mood,
  consent: z.literal(true),
}).strict();
export interface CityGroup { city_id: string; mood: string; period: 'now' | 'before'; count: number }
export interface Checkin { id: string; city_id: string | null; public_map?:boolean; mood: string; day: string; slot: number; created_at: string }
export interface Progress { total: number; days: number; cities: number; slots: number; recentDays: string[]; legacyHours?:boolean; legacyPoints?:number }
export interface PersonalPulse { entries: Checkin[]; progress: Progress }

export function pulseSlot(timezone: string, now = new Date()) {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: timezone, hour: '2-digit', hourCycle: 'h23' }).format(now));
  return Math.floor(hour / 8);
}
export const SLOT_NAMES = ['Madrugada', 'Día', 'Tarde y noche'];
export function streakDays(days: string[], timezone: string, now = new Date()) {
  const today = localDate(now, timezone);
  const cursor = new Date(`${today}T12:00:00Z`);
  const set = new Set(days);
  if (!set.has(today)) cursor.setUTCDate(cursor.getUTCDate()-1);
  let streak = 0;
  while (set.has(cursor.toISOString().slice(0,10))) { streak++; cursor.setUTCDate(cursor.getUTCDate()-1); }
  return streak;
}
export function achievements(progress: Progress) {
  return [
    { icon:'✨', name:'Primera chispa', detail:'Tu primer check-in', unlocked:progress.total>=1 },
    { icon:'🌱', name:'Ya es ritual', detail:'Participá en 3 días distintos', unlocked:progress.days>=3 },
    ...(progress.legacyHours?[{ icon:'🌓', name:'Todas tus horas', detail:'Logro histórico · ya es tuyo', unlocked:true }]:[]),
    { icon:'🪐', name:'Una semana en órbita', detail:'Sumá 7 días participando', unlocked:progress.days>=7 },
    { icon:'💫', name:'Constelación', detail:'Sumá 30 días participando', unlocked:progress.days>=30 },
  ];
}

export function weekDays(timezone:string, now=new Date()) {
  const date=new Date(`${localDate(now,timezone)}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
  return Array.from({length:7},(_,index)=>{
    const day=new Date(date);day.setUTCDate(day.getUTCDate()+index);return day.toISOString().slice(0,10);
  });
}
