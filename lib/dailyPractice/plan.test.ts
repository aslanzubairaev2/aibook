import assert from "node:assert/strict";
import test from "node:test";
import { dailyPlan,eventFocus,parseLesson,type Attempt,type EventEvidence } from "./plan";
import { FOCUS,FOCUS_IDS,exercise,normalizeAnswer,choiceOptions } from "./catalog";
const day="2026-12-26";
const observation=(focus:typeof FOCUS_IDS[number])=>({focus,independent_errors:2,independent_correct:0,assisted:0,corrections:1,technical:0});
const lesson={lesson_day:day,observations:FOCUS_IDS.map(observation)};
test("daily limits and hides expected answers",()=>{
 const p=dailyPlan(day,[lesson],[],[]);
 assert.equal(p.length,4);assert.equal(p.flatMap(g=>g.items).length,8);
 assert.ok(p.every(g=>g.items.every(i=>!("answer" in i))));
 assert.deepEqual(dailyPlan(day,[],[],[]),[]);
});
test("only first independent learner errors count",()=>{
 const e:EventEvidence={trainer:"articles_cases",checks:"determiner",outcome:"incorrect",local_date:day,attempt_no:1,hint_used:false,answer_shown:false,meta:{key:"art:dat:pl:poss"}};
 assert.equal(eventFocus(e),"possessive_plural_dat");
 for(const v of [{...e,meta:{...e.meta,test_run:true}},{...e,attempt_no:2},{...e,hint_used:true},{...e,answer_shown:true},{...e,outcome:"technical"},{...e,meta:{...e.meta,answer_kind:"correction"}}])assert.equal(eventFocus(v),null);
});
test("assisted and wrong answers remain separate and return tomorrow; independent success spaces out",()=>{
 const l={lesson_day:day,observations:[observation("possessive_dat")]};
 const attempt=(d:string,s:number,outcome:Attempt["outcome"]):Attempt=>({focus:"possessive_dat",day:d,slot:s,outcome});
 const t=[attempt(day,0,"correct"),attempt(day,1,"assisted")];
 assert.equal(dailyPlan(day,[l],[],t)[0].items[1].outcome,"assisted");
 assert.equal(dailyPlan("2026-12-27",[l],[],t).length,1);
 const good=[attempt(day,0,"correct"),attempt(day,1,"correct"),attempt("2026-12-27",0,"correct"),attempt("2026-12-27",1,"correct")];
 assert.equal(dailyPlan("2026-12-28",[l],[],good).length,0);
 assert.equal(dailyPlan("2026-12-30",[l],[],good).length,1);
});
test("new teacher errors bring a topic back even during its interval",()=>{
 const first={lesson_day:"2026-12-23",observations:[observation("reflexive")]};
 const t:Attempt[]=["2026-12-23","2026-12-24"].flatMap(d=>[0,1].map(slot=>({focus:"reflexive",day:d,slot,outcome:"correct"})));
 assert.equal(dailyPlan(day,[first],[],t).length,0);
 assert.equal(dailyPlan(day,[first,{lesson_day:day,observations:[observation("reflexive")]}],[],t).length,1);
});
test("validation and catalogue",()=>{
 assert.throws(()=>parseLesson({client_key:"lesson",lesson_day:"2026-02-31",observations:[observation("reflexive")]},day));
 assert.throws(()=>parseLesson({client_key:"lesson",observations:[{focus:"unknown"}]},day));
 assert.throws(()=>parseLesson({client_key:"lesson",observations:[{focus:"reflexive",independent_errors:-1}]},day));
 assert.equal(parseLesson({client_key:"lesson",observations:[observation("reflexive")]},day).observations.length,1);
 for(const id of FOCUS_IDS){assert.ok(FOCUS[id].drills.length>=4);assert.notEqual(exercise(id,day,0).prompt,exercise(id,day,1).prompt)}
 assert.equal(normalizeAnswer("  Ihrem   Vater."),"ihrem vater");
 assert.notEqual(normalizeAnswer("ihren Vater"),normalizeAnswer("ihrem Vater"));
});

test("choices are deterministic, contain the checked target and are recognition not production",()=>{
 for(const focus of FOCUS_IDS)for(const slot of [0,1]){
  const opts=choiceOptions(focus,day,slot);if(!opts)continue;
  assert.equal(new Set(opts).size,opts.length);
  assert.ok(opts.includes(exercise(focus,day,slot).answer));
  assert.deepEqual(opts,choiceOptions(focus,day,slot));
 }
 const l={lesson_day:day,observations:[observation("reflexive")]};
 const t:Attempt[]=["2026-12-26","2026-12-27"].flatMap(d=>[0,1].map(slot=>({focus:"reflexive",day:d,slot,outcome:"correct",response_mode:"quick"})));
 assert.equal(dailyPlan("2026-12-28",[l],[],t).length,1);
});
test("same-day late teacher error resets a spaced topic for tomorrow",()=>{
 const l={lesson_day:"2026-12-23",observations:[observation("reflexive")]};
 const t:Attempt[]=["2026-12-23","2026-12-24","2026-12-27"].flatMap(d=>[0,1].map(slot=>({focus:"reflexive",day:d,slot,outcome:"correct",created_at:d+"T10:00:00Z"})));
 assert.equal(dailyPlan("2026-12-28",[l],[],t).length,0);
 assert.equal(dailyPlan("2026-12-28",[l,{lesson_day:"2026-12-27",created_at:"2026-12-27T13:00:00Z",observations:[observation("reflexive")]}],[],t).length,1);
});