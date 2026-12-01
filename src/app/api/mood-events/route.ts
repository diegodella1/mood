import { NextRequest,NextResponse } from 'next/server';
import { z } from 'zod';
import { requireUser } from '@/lib/session';
import { supabaseAdmin } from '@/lib/supabase/server';
import { journalError,limitJournal } from '@/lib/journal-server';
export async function POST(request:NextRequest){
 const session=requireUser(request);if(!session.ok)return session.response;
 const limited=await limitJournal(request,'event',session.userId);if(limited)return limited;
 const parsed=z.object({event:z.enum(['reward','reveal','visit'])}).strict().safeParse(await request.json().catch(()=>null));
 if(!parsed.success)return NextResponse.json({error:'Evento inválido.'},{status:400});
 const {error}=await supabaseAdmin.rpc('mood_event',{p_user:session.userId,p_event:parsed.data.event});
 return error?journalError():NextResponse.json({success:true});
}
