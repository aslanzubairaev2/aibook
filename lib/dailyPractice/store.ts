import type { SupabaseClient } from "@supabase/supabase-js";
import { dayInZone } from "@/lib/training/events";
import { FOCUS, FOCUS_IDS, exercise, isFocus, normalizeAnswer, choiceOptions } from "./catalog";
import { addDays, dailyPlan, parseLesson, type Lesson, type Attempt, type EventEvidence } from "./plan";
export function todayInZone(zone:unknown){return dayInZone(typeof zone==="string"?zone:"Europe/Berlin")}
export async function recordLesson(admin:SupabaseClient,userId:string,args:Record<string,unknown>){
  const lesson=parseLesson(args,todayInZone(args.time_zone));
  const {data:inserted,error}=await admin.from("daily_practice_lessons").upsert({...lesson,user_id:userId},{onConflict:"user_id,client_key",ignoreDuplicates:true}).select("client_key");
  if(error)throw new Error("Cannot save lesson observations: "+error.message);
  const {data:saved,error:readError}=await admin.from("daily_practice_lessons").select("client_key,lesson_day,observations").eq("user_id",userId).eq("client_key",lesson.client_key).single();
  if(readError)throw new Error("Cannot verify lesson observations");
  return {recorded:true, duplicate:!inserted?.length, client_key:saved.client_key, lesson_day:saved.lesson_day, observations:saved.observations};
}
export async function getPlan(admin:SupabaseClient,userId:string,today:string){
  const [l,e,a]=await Promise.all([
    admin.from("daily_practice_lessons").select("lesson_day,observations,created_at").eq("user_id",userId).gte("lesson_day",addDays(today,-90)).order("lesson_day",{ascending:false}).limit(150),
    admin.from("training_events").select("local_date,occurred_at,trainer,checks,form,outcome,attempt_no,hint_used,answer_shown,meta").eq("user_id",userId).gte("local_date",addDays(today,-14)).lte("local_date",today).in("outcome",["incorrect","dont_know"]).not("meta","cs",JSON.stringify({test_run:true})).order("occurred_at",{ascending:false}).limit(500),
    admin.from("daily_practice_attempts").select("focus,day,slot,outcome,response_mode,created_at").eq("user_id",userId).gte("day",addDays(today,-90)).lte("day",today).order("day",{ascending:false}).limit(2000)
  ]);
  if(l.error||e.error||a.error)throw new Error("Cannot read daily practice");
  const groups=dailyPlan(today,(l.data??[]) as Lesson[],(e.data??[]) as EventEvidence[],(a.data??[]) as Attempt[]);
  return {day:today,groups,catalogue:FOCUS_IDS.map(id=>({id,label:FOCUS[id].label})),limit:8};
}
export async function answerTask(admin:SupabaseClient,userId:string,today:string,args:Record<string,unknown>){
  const focus=args.focus,slot=args.slot,answer=args.answer;
  if(!isFocus(focus)||(slot!==0&&slot!==1)||typeof answer!=="string"||answer.length>300||(!answer.trim()&&args.assisted!==true)) throw new Error("Invalid task answer");
  if(args.day!==today)throw new Error("Refresh the daily plan");
  const plan=await getPlan(admin,userId,today);
  const item=plan.groups.find(g=>g.focus===focus)?.items.find(i=>i.slot===slot);
  if(!item)throw new Error("Task is not in today's plan");
  const expected=exercise(focus,today,slot).answer;
  const response_mode=args.response_mode??"written";
  if(response_mode!=="written"&&response_mode!=="quick"&&response_mode!=="voice")throw new Error("Invalid response mode");
  if(response_mode==="quick"&&args.assisted!==true&&!choiceOptions(focus,today,slot)?.includes(answer))throw new Error("Invalid choice");
  if(item.outcome)return {outcome:item.outcome,expected,response_mode:item.response_mode??"written"};
  const outcome=args.assisted===true?"assisted":normalizeAnswer(answer)===normalizeAnswer(expected)?"correct":"incorrect";
  const {error}=await admin.from("daily_practice_attempts").upsert({user_id:userId,focus,day:today,slot,outcome,response_mode},{onConflict:"user_id,day,focus,slot",ignoreDuplicates:true});
  if(error)throw new Error("Cannot save daily practice answer");
  const {data,error:readError}=await admin.from("daily_practice_attempts").select("outcome,response_mode").eq("user_id",userId).eq("focus",focus).eq("day",today).eq("slot",slot).single();
  if(readError)throw new Error("Cannot confirm daily practice answer");
  return {outcome:data.outcome,expected,response_mode:data.response_mode};
}
