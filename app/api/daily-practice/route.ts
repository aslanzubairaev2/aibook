import { NextResponse } from "next/server";
import { getUserFromRequest } from "@/lib/auth/serverUser";
import { supabaseAdmin } from "@/lib/db/supabase-admin";
import { answerTask,getPlan,todayInZone } from "@/lib/dailyPractice/store";
export const dynamic = "force-dynamic";
export async function GET(req:Request){
  const user=await getUserFromRequest(req);
  if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});
  if(!supabaseAdmin)return NextResponse.json({error:"Storage unavailable"},{status:503});
  try {return NextResponse.json(await getPlan(supabaseAdmin,user.id,todayInZone(new URL(req.url).searchParams.get("zone"))))}
  catch {return NextResponse.json({error:"Не удалось загрузить план."},{status:503})}
}
export async function POST(req:Request){
  const user=await getUserFromRequest(req);
  if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});
  if(!supabaseAdmin)return NextResponse.json({error:"Storage unavailable"},{status:503});
  try {const b=await req.json();return NextResponse.json(await answerTask(supabaseAdmin,user.id,todayInZone(b.zone),b))}
  catch {return NextResponse.json({error:"Не удалось сохранить ответ. Обновите план или повторите."},{status:400})}
}
