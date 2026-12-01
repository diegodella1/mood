import { NextRequest,NextResponse } from 'next/server';
import { requireUser } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { journalError } from '@/lib/journal-server';
export async function GET(request:NextRequest){
 const session=requireUser(request);if(!session.ok)return session.response;
 const raw=request.nextUrl.searchParams.get('offset')||'0';
 if(!/^\d{1,9}$/.test(raw))return NextResponse.json({error:'Página inválida.'},{status:400});
 const offset=Number(raw);
 const [membership,contributions,follow,awards,events]=await Promise.all([
   supabaseAdmin.from('mood_members').select('circle_id,joined_at').eq('user_id',session.userId).maybeSingle(),
   supabaseAdmin.from('mood_contributions').select('circle_id,day,mood,source_id').eq('user_id',session.userId).order('day').range(offset,offset+100),
   supabaseAdmin.from('mood_city_follows').select('city_id,first_day,last_day,completed').eq('user_id',session.userId).maybeSingle(),
   supabaseAdmin.from('mood_legacy_awards').select('hours,points').eq('user_id',session.userId).maybeSingle(),
   supabaseAdmin.from('mood_events').select('event,day').eq('user_id',session.userId).gte('day',new Date(Date.now()-30*86400000).toISOString().slice(0,10)),
 ]);
 if([membership,contributions,follow,awards,events].some(r=>r.error))return journalError();
 return NextResponse.json({membership:membership.data,contributions:contributions.data!.slice(0,100),follow:follow.data,awards:awards.data,events:events.data,next:contributions.data!.length>100?offset+100:null});
}
