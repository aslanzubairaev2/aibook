import type { SupabaseClient } from "@supabase/supabase-js";
import type { McpToolDef } from "./tools";
import { FOCUS_IDS } from "@/lib/dailyPractice/catalog";
import { getPlan, recordLesson, todayInZone } from "@/lib/dailyPractice/store";
const counts={type:"integer",minimum:0,maximum:50};
export const DAILY_TOOLS:McpToolDef[]=[
  {name:"submit_daily_lesson",title:"Ошибки после урока",description:"Record explicit teacher observations for the home daily practice queue after a real lesson. Use a stable client_key per lesson (duplicate calls do not change it). Supply observed counts only, separate independent errors/correct, assisted, corrections, technical. Do not copy dialogue, personal data or agent test events. Focus catalogue: "+FOCUS_IDS.join(", ")+". Repeated errors are prioritised, two varied short exercises per focus; no card/deck mutation.",inputSchema:{type:"object",properties:{client_key:{type:"string"},lesson_day:{type:"string",description:"YYYY-MM-DD learner day, default today"},time_zone:{type:"string"},observations:{type:"array",minItems:1,maxItems:12,items:{type:"object",properties:{focus:{type:"string",enum:FOCUS_IDS},independent_errors:counts,independent_correct:counts,assisted:counts,corrections:counts,technical:counts},required:["focus"],additionalProperties:false}}},required:["client_key","observations"],additionalProperties:false},annotations:{readOnlyHint:false,idempotentHint:true,destructiveHint:false,openWorldHint:false}},
  {name:"get_daily_practice",title:"Что повторить сегодня",description:"Read learner's bounded daily queue, catalogue and completed independent/assisted answers. No answers exposed before learner submission. Teacher observations and real trainer evidence are kept apart.",inputSchema:{type:"object",properties:{time_zone:{type:"string"}},additionalProperties:false},annotations:{readOnlyHint:true,openWorldHint:false}},
];
type Ctx={admin:SupabaseClient;userId:string;origin:string};
export const DAILY_HANDLERS:Record<string,(ctx:Ctx,args:Record<string,unknown>)=>Promise<unknown>>={
 submit_daily_lesson:(ctx,args)=>recordLesson(ctx.admin,ctx.userId,args),
 get_daily_practice:(ctx,args)=>getPlan(ctx.admin,ctx.userId,todayInZone(args.time_zone))
};
