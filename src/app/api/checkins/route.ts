import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { limitJournal, journalError } from '@/lib/journal-server';
import { destinationSchema } from '@/lib/circles';
import { circleError } from '@/lib/circle-server';
import { checkinSchema } from '@/lib/checkins';

export async function GET(request: NextRequest) {
  if (request.nextUrl.searchParams.get('view') === 'export') {
    const session=requireUser(request);
    if(!session.ok) return session.response;
    const cursor=request.nextUrl.searchParams.get('after');
    if(cursor&&!/^[a-f\d-]{36}$/i.test(cursor)) return NextResponse.json({error:'Cursor inválido.'},{status:400});
    let query=supabaseAdmin.from('city_checkins').select('id,city_id,mood,day,slot,created_at,public_map').eq('user_id',session.userId).order('id').limit(101);
    if(cursor)query=query.gt('id',cursor);
    const {data,error}=await query;
    if(error)return journalError();
    return NextResponse.json({entries:data.slice(0,100),next:data.length>100?data[99].id:null});
  }
  if (request.nextUrl.searchParams.get('view') === 'mine') {
    const session = requireUser(request);
    if (!session.ok) return session.response;
    const [entries, progress, awards] = await Promise.all([
      supabaseAdmin.from('city_checkins').select('id,city_id,mood,day,slot,created_at,public_map').eq('user_id',session.userId).order('created_at',{ascending:false}).limit(100),
      supabaseAdmin.rpc('city_checkin_progress',{p_user:session.userId}),
      supabaseAdmin.from('mood_legacy_awards').select('hours,points').eq('user_id',session.userId).maybeSingle(),
    ]);
    if (entries.error || progress.error || awards.error) return journalError();
    return NextResponse.json({entries:entries.data,progress:{...progress.data,legacyHours:awards.data?.hours??false,legacyPoints:awards.data?.points??0}});
  }
  const {data,error}=await supabaseAdmin.rpc('city_checkin_map');
  if(error) return journalError();
  return NextResponse.json({groups:data,updatedAt:new Date().toISOString()});
}
export async function POST(request:NextRequest) {
  const session=requireUser(request);
  if(!session.ok) return session.response;
  const limited=await limitJournal(request,'checkin',session.userId);
  if(limited) return limited;
  const body=await request.json().catch(()=>null);
  const legacy=checkinSchema.safeParse(body);
  const parsed=destinationSchema.safeParse(body);
  if(!legacy.success&&!parsed.success) return NextResponse.json({error:'Elegí emoción, destino y ciudad si publicás al mapa.'},{status:400});
  const value=parsed.success?parsed.data:{mood:legacy.data!.mood,cityId:legacy.data!.cityId,destinations:{map:true,circle:false}};
  const {data,error}=await supabaseAdmin.rpc('mood_checkin_save',{p_user:session.userId,p_city:value.cityId||null,p_mood:value.mood,p_map:value.destinations.map,p_circle:value.destinations.circle});
  return error?circleError(error):NextResponse.json(data);
}
export async function DELETE(request:NextRequest) {
  const session=requireUser(request);
  if(!session.ok) return session.response;
  const id=request.nextUrl.searchParams.get('id');
  if(!id || !/^[a-f\d-]{36}$/i.test(id)) return NextResponse.json({error:'Registro inválido.'},{status:400});
  const {error}=await supabaseAdmin.from('city_checkins').delete().eq('id',id).eq('user_id',session.userId);
  return error?journalError():NextResponse.json({success:true});
}
