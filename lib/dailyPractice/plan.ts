import { FOCUS, isFocus, type Focus, exercise, choiceOptions } from "./catalog";
export type Observation = {focus:Focus; independent_errors:number; assisted:number; corrections:number; technical:number; independent_correct:number};
export type Lesson = {lesson_day:string; created_at?:string; observations:Observation[]};
export type DailyResponseMode = "written"|"quick"|"voice";
export type Attempt = {focus:Focus; day:string; slot:number; created_at?:string; response_mode?:DailyResponseMode; outcome:"correct"|"incorrect"|"assisted"|"technical"};
export type EventEvidence = {local_date:string; occurred_at?:string; trainer:string; checks:string; form?:string|null; outcome:string; attempt_no:number; hint_used:boolean; answer_shown:boolean; meta:Record<string,unknown>};
export const addDays=(s:string,n:number)=>{const d=new Date(s+"T12:00:00Z");d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)};
export function eventFocus(e:EventEvidence):Focus | null {
  if(e.meta.test_run || e.meta.correction_of || e.meta.repeat_of || e.meta.answer_kind==="assisted" || e.meta.answer_kind==="correction" || e.attempt_no!==1 || e.hint_used || e.answer_shown || !["incorrect","dont_know"].includes(e.outcome)) return null;
  if(e.trainer==="reflexive_pronouns") return "reflexive";
  if(e.trainer==="pronouns") return "personal_pronouns";
  if(e.trainer==="prepositions") return "prepositions";
  if(e.trainer==="verb_prepositions") return Array.isArray(e.meta.error_types) && e.meta.error_types.some(t=>["wrong_preposition","missing_preposition","extra_preposition"].includes(String(t))) ? "prepositions" : "verb_case";
  if(e.trainer==="articles_cases" && typeof e.meta.key==="string" && e.meta.key.endsWith(":poss")){
    const [,c,g]=e.meta.key.split(":");
    return c==="nom"?"possessive_nom":c==="acc"?"possessive_acc":c==="dat"?(g==="pl"?"possessive_plural_dat":"possessive_dat"):null;
  }
  if(e.trainer==="verbs" && e.checks==="form" && /partizip|perfekt/i.test(e.form??"")) return "perfekt";
  return null;
}
export function parseLesson(raw:Record<string,unknown>,today:string) {
  const client_key=raw.client_key, lesson_day=raw.lesson_day??today;
  if(typeof client_key!=="string"||!/^[a-zA-Z0-9._:-]{1,80}$/.test(client_key)) throw new Error("client_key: 1–80 safe characters");
  if(typeof lesson_day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(lesson_day)||!Number.isFinite(Date.parse(lesson_day))||addDays(lesson_day,0)!==lesson_day||lesson_day>today) throw new Error("lesson_day must be a valid past or current date");
  if(!Array.isArray(raw.observations)||!raw.observations.length||raw.observations.length>12) throw new Error("observations must contain 1–12 entries");
  const seen=new Set<Focus>();
  const observations=raw.observations.map(v=>{
    if(!v||typeof v!=="object"||!isFocus(v.focus)||seen.has(v.focus)) throw new Error("Unknown or duplicate focus");
    seen.add(v.focus);
    const count=(key:string)=>{const n=v[key]??0;if(!Number.isInteger(n)||n<0||n>50)throw new Error(key+" must be an integer 0–50");return n as number};
    return {focus:v.focus,independent_errors:count("independent_errors"),assisted:count("assisted"),corrections:count("corrections"),technical:count("technical"),independent_correct:count("independent_correct")};
  });
  return {client_key,lesson_day,observations};
}
/** No automatic mastery from corrections or technical outcomes. Maximum four focus areas and eight items/day. */
export function dailyPlan(today:string, lessons:Lesson[], events:EventEvidence[], attempts:Attempt[]) {
  const byFocus=new Map<Focus,{latest:string; latestTs:string; weight:number; teacher:boolean}>();
  const add=(focus:Focus,day:string,weight:number,teacher:boolean,stamp?:string)=>{
    if(day>today||weight<=0)return;
    const prev=byFocus.get(focus);
    byFocus.set(focus,{latest:!prev||prev.latest<day?day:prev.latest,latestTs:!prev||prev.latest<day?(stamp??""):prev.latest===day&&stamp&&stamp>prev.latestTs?stamp:prev.latestTs,weight:(prev?.weight??0)+weight*Math.max(0.1,1-(Date.parse(today)-Date.parse(day))/2592000000),teacher:teacher||!!prev?.teacher});
  };
  for(const l of lessons) for(const o of l.observations) add(o.focus,l.lesson_day,o.independent_errors*3+o.assisted, true,l.created_at);
  for(const e of events){const f=eventFocus(e);if(f)add(f,e.local_date,1,false,e.occurred_at);}
  // Keep the focus active even if the historical lesson has aged out.
  for(const a of attempts) if(!byFocus.has(a.focus))add(a.focus,a.day,1,false);
  const candidates=[...byFocus].map(([focus,e])=>{
    const tries=attempts.filter(a=>a.focus===focus && a.day<=today);
    const dates=[...new Set(tries.map(a=>a.day))].sort().reverse();
    const last=dates[0];
    const passed=(d:string)=>{const rows=tries.filter(a=>a.day===d);return rows.length===2&&rows.every(a=>a.outcome==="correct"&&a.response_mode!=="quick")&&!(d===e.latest&&e.latestTs&&rows.every(a=>a.created_at&&a.created_at<e.latestTs))};
    let streak=0; for(const d of dates){if(d<e.latest||!passed(d))break;streak++;}
    const due=!last||e.latest>last?e.latest:addDays(last,[1,1,3,7,14][Math.min(4,streak)]);
    return {focus, ...e, due, today:tries.filter(a=>a.day===today), streak};
  }).filter(c=>c.due<=today||c.today.length>0)
    .sort((a,b)=>Number(b.today.length>0)-Number(a.today.length>0)||Number(b.latest===today)-Number(a.latest===today)||b.weight-a.weight||a.due.localeCompare(b.due)||a.focus.localeCompare(b.focus)).slice(0,4);
  return candidates.map(c=>({focus:c.focus,label:FOCUS[c.focus].label,reason:c.teacher?"Из урока":"Из практики", items:[0,1].map(slot=>{const task=exercise(c.focus,today,slot);const a=c.today.find(x=>x.slot===slot);return {slot,prompt:task.prompt,options:choiceOptions(c.focus,today,slot),response_mode:a?.response_mode??null,outcome:a?.outcome??null}})}));
}
