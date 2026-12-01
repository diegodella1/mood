import { z } from 'zod';
import { checkinSchema } from './checkins';
import { isValidCityId } from './cities-geo';

export const destinationSchema = z.object({
  mood: checkinSchema.shape.mood,
  cityId: z.string().optional(),
  destinations: z.object({ map: z.boolean(), circle: z.boolean() }).strict(),
}).strict().superRefine((value, ctx) => {
  if (!value.destinations.map && !value.destinations.circle) ctx.addIssue({code:'custom',message:'Elegí un destino.'});
  if (value.destinations.map && (!value.cityId || !isValidCityId(value.cityId))) ctx.addIssue({code:'custom',message:'Elegí una ciudad válida.'});
});
export const circleActionSchema = z.discriminatedUnion('action', [
  z.object({action:z.literal('create'),name:z.string().trim().min(1).max(40)}).strict(),
  z.object({action:z.literal('join'),token:z.string().regex(/^[a-f0-9]{64}$/)}).strict(),
  z.object({action:z.enum(['leave','close','invite'])}).strict(),
]);
export interface CircleRound { day:string; revealed:boolean; counts:{mood:string;count:number}[] }
export interface Circle { id:string;name:string;timezone:string;owner:boolean;members:number;day:string;closesAt:string;mine:{mood:string;sourceId:string}|null;rounds:CircleRound[] }
export interface CircleState { enabled:boolean;circle:Circle|null }
export interface Follow { city_id:string;first_day:string;last_day:string;completed:boolean }

export async function readMoodData(url:string) {
  const response=await fetch(url,{cache:'no-store'});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error||'No pudimos conectar. Volvé a intentar.');
  return result;
}
export async function sendMoodData(url:string,body:unknown,method='POST') {
  const response=await fetch(url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();
  if(!response.ok) throw new Error(result.error||'No pudimos guardar. Tu selección sigue acá.');
  return result;
}
export function recordMoodEvent(event:'reward'|'reveal'|'visit') {
  void sendMoodData('/api/mood-events',{event}).catch(()=>{});
}
