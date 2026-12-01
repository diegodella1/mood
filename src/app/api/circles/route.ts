import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { hashKey, journalError, limitJournal } from '@/lib/journal-server';
import { circleActionSchema } from '@/lib/circles';
import { circleError,circlesEnabled } from '@/lib/circle-server';

export async function GET(request:NextRequest) {
  const session=requireUser(request);if(!session.ok)return session.response;
  try {
    const enabled=await circlesEnabled();
    if(!enabled)return NextResponse.json({enabled:false,circle:null});
    const {data,error}=await supabaseAdmin.rpc('mood_circle_state',{p_user:session.userId});
    return error?journalError():NextResponse.json({enabled,circle:data});
  }catch{return journalError();}
}
export async function POST(request:NextRequest) {
  const session=requireUser(request);if(!session.ok)return session.response;
  const limited=await limitJournal(request,'circle',session.userId);if(limited)return limited;
  const parsed=circleActionSchema.safeParse(await request.json().catch(()=>null));
  if(!parsed.success)return NextResponse.json({error:'Revisá el nombre o el enlace de invitación.'},{status:400});
  const action=parsed.data;
  const token=action.action==='create'||action.action==='invite'?randomBytes(32).toString('hex'):null;
  const {data,error}=await supabaseAdmin.rpc('mood_circle_action',{
    p_user:session.userId,p_action:action.action,p_name:'name' in action?action.name:null,
    p_hash:token?hashKey(token):'token' in action?hashKey(action.token):null,
  });
  return error?circleError(error):NextResponse.json({circle:data,token});
}
