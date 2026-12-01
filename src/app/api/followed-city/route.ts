import { NextRequest,NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { isValidCityId } from '@/lib/cities-geo';
import { journalError,limitJournal } from '@/lib/journal-server';
const schema=z.object({cityId:z.string().refine(isValidCityId),visit:z.boolean()}).strict();
export async function GET(request:NextRequest){
 const session=requireUser(request);if(!session.ok)return session.response;
 const {data,error}=await supabaseAdmin.from('mood_city_follows').select('city_id,first_day,last_day,completed').eq('user_id',session.userId).maybeSingle();
 return error?journalError():NextResponse.json({follow:data});
}
export async function POST(request:NextRequest){
 const session=requireUser(request);if(!session.ok)return session.response;
 const limited=await limitJournal(request,'follow',session.userId);if(limited)return limited;
 const parsed=schema.safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:'Elegí una ciudad válida.'},{status:400});
 const {data,error}=await supabaseAdmin.rpc('mood_follow',{p_user:session.userId,p_city:parsed.data.cityId,p_visit:parsed.data.visit});
 return error?journalError():NextResponse.json({follow:data});
}
