import { NextResponse } from 'next/server';
import { supabaseAdmin } from './supabase/server';
import { journalError } from './journal-server';

export async function circlesEnabled() {
  const {data,error}=await supabaseAdmin.from('mood_features').select('enabled').eq('name','circles').single();
  if(error) throw new Error('Feature state unavailable');
  return data.enabled===true;
}
export function circleError(error:{code?:string;message?:string}) {
  return error.code==='P0001'?NextResponse.json({error:error.message},{status:409}):journalError();
}
