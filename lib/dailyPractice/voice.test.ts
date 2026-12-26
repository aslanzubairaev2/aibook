import assert from "node:assert/strict";
import test from "node:test";
import { dailyResponseMode,speechErrorMessage } from "./voice";
import { dailyPlan,type Attempt } from "./plan";

test("voice only means an unchanged user-confirmed transcript, not automatic scoring",()=>{
 assert.equal(dailyResponseMode(false,"mit ihrem Vater","mit ihrem Vater"),"voice");
 assert.equal(dailyResponseMode(false,"mit ihrem Vater","mit ihren Vater"),"written");
 assert.equal(dailyResponseMode(false,"mit ihrem Vater",null),"written");
 assert.equal(dailyResponseMode(true,"mit ihrem Vater","mit ihrem Vater"),"quick");
});
test("speech errors offer retry or text, never a learner failure",()=>{
 for(const error of ["not-allowed","service-not-allowed","no-speech","audio-capture","unsupported","timeout","network"]){
  assert.match(speechErrorMessage(error),/ответ|текст/);
 }
 assert.match(speechErrorMessage("not-allowed"),/доступа к микрофону/);
});
test("confirmed voice and typed successes advance independent scheduling, recognition does not",()=>{
 const lesson={lesson_day:"2026-12-26",observations:[{focus:"possessive_dat" as const,independent_errors:2,independent_correct:0,assisted:0,corrections:0,technical:0}]};
 const attempts:Attempt[]=["2026-12-26","2026-12-27"].flatMap(day=>[0,1].map(slot=>({focus:"possessive_dat",day,slot,outcome:"correct",response_mode:slot===0?"voice":"written"})));
 assert.equal(dailyPlan("2026-12-28",[lesson],[],attempts).length,0);
 assert.equal(dailyPlan("2026-12-30",[lesson],[],attempts).length,1);
});
