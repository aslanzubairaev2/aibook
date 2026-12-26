import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {align,scoreItem,uncertain,wavSeconds,planBudget,providerRequest,transcribe,PROVIDERS} from "../../scripts/benchmark/speech-benchmark.mjs";
const corpus=JSON.parse(await readFile(new URL("../../scripts/benchmark/corpus-de-a1.json",import.meta.url),"utf8"));
test("72 unique prompts and paired controlled scripts",()=>{
  assert.equal(corpus.length,72);assert.equal(new Set(corpus.map(x=>x.id)).size,72);
  for(let i=0;i<corpus.length;i+=2){assert.equal(corpus[i].readText,corpus[i+1].acceptedText);assert.notEqual(corpus[i].readText,corpus[i+1].readText);}
});
test("WER ignores case and punctuation but not German endings",()=>{
  assert.equal(align("Mit ihrem Vater!", "mit ihren Vater").wer,1/3);
  assert.equal(align("Äpfel","Apfel").wer,1);
  assert.equal(align("Ich bin hier. Danach gehe ich.","Ich bin hier").edits.filter(e=>e.kind==="deletion").length,3);
});
test("false correction and masked error proxies only on manually verified exact reference",()=>{
  const [good,bad]=corpus;
  const r={mode:"read-controlled",reference:good.readText,referenceVerified:true};
  const s=scoreItem(good,r,{status:"ok",text:bad.readText});
  assert.equal(s.determinerErrors,1);assert.equal(s.falseCorrectionProxy,true);
  const t=scoreItem(bad,{...r,reference:bad.readText},{status:"ok",text:good.readText});
  assert.equal(t.maskedErrorProxy,true);
  assert.equal(scoreItem(good,{...r,referenceVerified:false},{status:"ok",text:bad.readText}).falseCorrectionProxy,false);
});
test("uncertain on missing results or disagreement",()=>{
  const agree=Object.fromEntries(PROVIDERS.map(p=>[p,{status:"ok",text:"Ich bin hier."}]));
  assert.equal(uncertain(agree),false);
  assert.equal(uncertain({...agree,azure:{status:"technical"}}),true);
  assert.equal(uncertain({...agree,azure:{status:"ok",text:"Ich bin"}}),true);
});
test("budget must be explicitly supplied and preflight enforces cap",()=>{
  assert.equal(planBudget(2,1,{azure:0.1,gemini:0.1,deepgram:0.1}),0.6000000000000001);
  assert.throws(()=>planBudget(50,1,{azure:0.1,gemini:0.1,deepgram:0.1}));
  assert.throws(()=>planBudget(1,1,{}));
});
function makeWav(){
  const b=Buffer.alloc(32044);b.write("RIFF",0);b.writeUInt32LE(b.length-8,4);b.write("WAVEfmt ",8);b.writeUInt32LE(16,16);b.writeUInt16LE(1,20);b.writeUInt16LE(1,22);b.writeUInt32LE(16000,24);b.writeUInt32LE(32000,28);b.writeUInt16LE(2,32);b.writeUInt16LE(16,34);b.write("data",36);b.writeUInt32LE(b.length-44,40);return b;
}
test("canonical wav validation",()=>{const b=makeWav();assert.equal(wavSeconds(b),1);b.writeUInt16LE(2,22);assert.throws(()=>wavSeconds(b));});
test("all live requests include ONLY audio and language; no reference text or hints",()=>{
 const wav=makeWav(), env={AZURE_SPEECH_REGION:"eastus",AZURE_SPEECH_KEY:"x",GEMINI_API_KEY:"y",DEEPGRAM_API_KEY:"z"};
 const gem=providerRequest("gemini",wav,env);
 assert.equal(JSON.parse(gem.body).generation_config.transcription_config.mode.type,"verbatim");
 assert.equal(JSON.parse(gem.body).generation_config.transcription_config.custom_vocabulary,undefined);
 assert.equal(providerRequest("azure",wav,env).headers["Pronunciation-Assessment"],undefined);
 const dg=providerRequest("deepgram",wav,env);assert.equal(new URL(dg.url).searchParams.has("keyterm"),false);assert.equal(dg.body,wav);
});
test("mock provider responses: exact transcript, no authorization or real cost",async()=>{
 const env={AZURE_SPEECH_REGION:"eastus",AZURE_SPEECH_KEY:"x",GEMINI_API_KEY:"y",DEEPGRAM_API_KEY:"z"};
 const data={azure:{RecognitionStatus:"Success",NBest:[{Lexical:"mit ihrem vater",Confidence:.8}]},gemini:{status:"completed",output_text:"Mit ihrem Vater."},deepgram:{results:{channels:[{alternatives:[{transcript:"mit ihrem Vater",confidence:.9}]}]}}};
 let calls=0;
 const results={};
 for(const p of PROVIDERS)results[p]=await transcribe(p,makeWav(),{env,fetchFn:async()=>{calls++;return {ok:true,json:async()=>data[p]};}});
 assert.equal(calls,3);assert.equal(uncertain(results),false);
 const failed=await transcribe("azure",makeWav(),{env,fetchFn:async()=>({ok:false,status:429})});
 assert.equal(failed.status,"technical");assert.equal(failed.httpStatus,429);
});
