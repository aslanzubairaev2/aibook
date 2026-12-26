#!/usr/bin/env node
import { readFile,writeFile,realpath,stat } from "node:fs/promises";
import { dirname,resolve,relative,isAbsolute } from "node:path";
import { fileURLToPath,pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";

export const PROVIDERS = ["azure","gemini","deepgram"];
export const MODELS = {azure:"azure-short-rest/de-DE",gemini:"gemini-3.5-transcribe",deepgram:"nova-3/de"};
export const tokens = text => String(text ?? "").normalize("NFC").toLocaleLowerCase("de-DE").match(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu) ?? [];
export function align(reference,hypothesis){
  const r=tokens(reference), h=tokens(hypothesis), n=r.length,m=h.length;
  const d=Array.from({length:n+1},()=>Array(m+1).fill(0));
  for(let i=0;i<=n;i++) d[i][0]=i;
  for(let j=0;j<=m;j++) d[0][j]=j;
  for(let i=1;i<=n;i++) for(let j=1;j<=m;j++) d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+Number(r[i-1]!==h[j-1]));
  const edits=[]; let i=n,j=m;
  while(i||j){
    if(i&&j&&d[i][j]===d[i-1][j-1]+Number(r[i-1]!==h[j-1])){
      edits.push({kind:r[i-1]===h[j-1]?"match":"substitution",ref:r[--i],hyp:h[--j]});
    }else if(i&&d[i][j]===d[i-1][j]+1){edits.push({kind:"deletion",ref:r[--i],hyp:null});}
    else{edits.push({kind:"insertion",ref:null,hyp:h[--j]});}
  }
  return {referenceWords:n, errors:d[n][m], wer:n?d[n][m]/n:null, edits:edits.reverse()};
}
const possessive=/^(?:mein|dein|sein|ihr|unser|euer|eur)(?:e|en|em|er|es)?$/u;
export function scoreItem(prompt,record,result){
  if(typeof result?.text!=="string"||result.status!=="ok") return {status:"unavailable"};
  const a=align(record.reference,result.text), determiner=a.edits.filter(e=>e.ref&&possessive.test(e.ref));
  const canonical=x=>tokens(x).join(" ");
  // Conservative controlled proxy only: the actual spoken reference was manually checked
  // as the exact correct or deliberately incorrect script. Do not equate transcript with grammar.
  const comparable=record.mode==="read-controlled" && record.referenceVerified===true &&
    canonical(record.reference)===canonical(prompt.readText);
  const targetMatch=canonical(result.text)===canonical(prompt.acceptedText);
  const refMatch=canonical(record.reference)===canonical(prompt.acceptedText);
  return {...a,status:"ok",determinerWords:determiner.length,determinerErrors:determiner.filter(e=>e.kind!=="match").length,
    omissions:a.edits.filter(e=>e.kind==="deletion").length,
    falseCorrectionProxy:comparable&&refMatch&&!targetMatch, maskedErrorProxy:comparable&&!refMatch&&targetMatch,
    controlledComparable:comparable};
}
export function uncertain(results){
  // Conservative reporting policy. Agreement is not proof of correct pronunciation.
  const good=PROVIDERS.map(p=>results[p]).filter(r=>r?.status==="ok"&&tokens(r.text).length);
  return good.length!==PROVIDERS.length||good.some(r=>typeof r.confidence==="number"&&r.confidence<0.7)||new Set(good.map(r=>tokens(r.text).join(" "))).size!==1;
}
export function wavSeconds(b){
  if(b.length<46||b.length>44+30*32000||b.length%2||
    b.toString("ascii",0,4)!=="RIFF"||b.toString("ascii",8,16)!=="WAVEfmt "||
    b.toString("ascii",36,40)!=="data"||b.readUInt32LE(4)!==b.length-8||
    b.readUInt32LE(16)!==16||b.readUInt16LE(20)!==1||b.readUInt16LE(22)!==1||
    b.readUInt32LE(24)!==16000||b.readUInt32LE(28)!==32000||b.readUInt16LE(32)!==2||
    b.readUInt16LE(34)!==16||b.readUInt32LE(40)!==b.length-44)throw Error("Expected canonical mono PCM 16kHz WAV, <=30s");
  const seconds=(b.length-44)/32000;
  if(seconds<0.3)throw Error("Recording too short");
  return seconds;
}
export function planBudget(count,budget,caps){
  if(!Number.isInteger(count)||count<1||count>100||!Number.isFinite(budget)||budget<=0||
    PROVIDERS.some(p=>!Number.isFinite(caps?.[p])||caps[p]<=0))throw Error("Explicit positive budget and per-request upper estimates required for all three providers");
  const estimate=count*PROVIDERS.reduce((a,p)=>a+caps[p],0);
  if(estimate>budget+1e-10)throw Error("Estimated run exceeds budget: "+estimate.toFixed(4));
  return estimate;
}
export function providerRequest(provider,wav,env){
  const auth=(key)=>{if(!env[key])throw Error("Missing "+key);return env[key];};
  if(provider==="azure"){
    const region=env.AZURE_SPEECH_REGION;
    if(!/^[a-z0-9]+$/.test(region||"")) throw Error("Invalid Azure region");
    return {url:"https://"+region+".stt.speech.microsoft.com/speech/recognition/conversation/cognitiveservices/v1?language=de-DE&format=detailed",
      headers:{"Ocp-Apim-Subscription-Key":auth("AZURE_SPEECH_KEY"),"Content-Type":"audio/wav; codecs=audio/pcm; samplerate=16000",Accept:"application/json"},body:wav};
  }
  if(provider==="gemini") return {url:"https://generativelanguage.googleapis.com/v1beta/interactions",
    headers:{"Content-Type":"application/json","x-goog-api-key":auth("GEMINI_API_KEY")},
    body:JSON.stringify({model:MODELS.gemini,store:false,input:[{type:"audio",data:wav.toString("base64"),mime_type:"audio/wav"}],
      generation_config:{transcription_config:{language_codes:["de"],mode:{type:"verbatim"}}}})};
  if(provider==="deepgram")return {url:"https://api.deepgram.com/v1/listen?model=nova-3&language=de&smart_format=false&punctuate=false&filler_words=true",
    headers:{Authorization:"Token "+auth("DEEPGRAM_API_KEY"),"Content-Type":"audio/wav"},body:wav};
  throw Error("Unknown provider");
}
export function parseProvider(provider,data){
  if(provider==="azure"){
    if(data.RecognitionStatus!=="Success")throw Error("Azure "+(data.RecognitionStatus||"no status"));
    return {text:data.NBest?.[0]?.Lexical??data.DisplayText??"",confidence:data.NBest?.[0]?.Confidence??null,model:MODELS.azure};
  }
  if(provider==="gemini"){
    if(data.status&&data.status!=="completed")throw Error("Gemini incomplete");
    return {text:data.output_text||data.steps?.filter(s=>s.type==="model_output").flatMap(s=>s.content||[]).filter(s=>s.type==="text").map(s=>s.text||"").join("")||"",confidence:null,model:MODELS.gemini};
  }
  const a=data.results?.channels?.[0]?.alternatives?.[0];
  return {text:a?.transcript??"",confidence:a?.confidence??null,model:data.metadata?.model_info?Object.values(data.metadata.model_info).map(x=>x.version||x.name).join(";"):MODELS.deepgram};
}
export async function transcribe(provider,wav,{fetchFn=fetch,env=process.env}={}){
  const started=performance.now();
  try{
    const req=providerRequest(provider,wav,env);
    const response=await fetchFn(req.url,{method:"POST",headers:req.headers,body:req.body,signal:AbortSignal.timeout(45000)});
    if(!response.ok)return {status:"technical",httpStatus:response.status,model:MODELS[provider],ms:performance.now()-started};
    const parsed=parseProvider(provider,await response.json());
    return {...parsed,status:tokens(parsed.text).length?"ok":"technical",ms:performance.now()-started};
  }catch{return {status:"technical",model:MODELS[provider],ms:performance.now()-started};}
}
const json=async path=>JSON.parse(await readFile(path,"utf8"));
const corpusPath=fileURLToPath(new URL("./corpus-de-a1.json",import.meta.url));
export async function main([command,manifestPath,outputPath]){
  if(!["init","plan","run","score"].includes(command)||!manifestPath)throw Error("Usage: node speech-benchmark.mjs init manifest.json | plan manifest.json | run manifest.json results.json | score manifest.json results.json");
  const corpus=await json(corpusPath);
  if(command==="init"){
    await writeFile(manifestPath,JSON.stringify({schemaVersion:1,consent:{allowExternalProcessing:false,providers:[]},budgetUSD:0,maxCostPerRequestUSD:{},items:corpus.map(p=>({id:p.id,mode:p.mode,reference:"",referenceVerified:false,audio:"",condition:p.recordingCondition}))},null,2),{flag:"wx",mode:0o600});return;
  }
  const manifest=await json(manifestPath), byId=new Map(corpus.map(p=>[p.id,p]));
  if(manifest.schemaVersion!==1||!Array.isArray(manifest.items))throw Error("Invalid manifest");
  const selected=manifest.items.filter(x=>x.audio);
  if(selected.length<1||selected.length>100||new Set(selected.map(x=>x.id)).size!==selected.length||
    selected.some(x=>!byId.has(x.id)||!x.referenceVerified||!tokens(x.reference).length))throw Error("Require unique known prompts and verified verbatim transcripts for every recording");
  if(command==="score"){
    if(!outputPath)throw Error("Specify an existing results file");
    const results=await json(outputPath);
    const summary={};
    for(const p of PROVIDERS){
      let words=0,errors=0,det=0,detErr=0,omissions=0,falseCorrection=0,maskedError=0,controlled=0,unavailable=0,ms=[];
      for(const row of selected){
        const result=results.items?.find(x=>x.id===row.id)?.providers?.[p];
        const s=scoreItem(byId.get(row.id),row,result);
        if(s.status!=="ok"){unavailable++;continue;}
        words+=s.referenceWords;errors+=s.errors;det+=s.determinerWords;detErr+=s.determinerErrors;
        omissions+=s.omissions;falseCorrection+=Number(s.falseCorrectionProxy);maskedError+=Number(s.maskedErrorProxy);
        controlled+=Number(s.controlledComparable);if(Number.isFinite(result.ms))ms.push(result.ms);
      }
      ms.sort((a,b)=>a-b);
      summary[p]={selected:selected.length,unavailable,words,errors,wer:words?errors/words:null,determinerWords:det,determinerErrors:detErr,omissions,controlled,falseCorrectionProxy:falseCorrection,maskedErrorProxy:maskedError,medianMs:ms.length?ms[Math.floor(ms.length/2)]:null};
    }
    console.log(JSON.stringify({summary,disagreements:selected.filter(row=>uncertain(results.items?.find(x=>x.id===row.id)?.providers??{})).length,estimatedCostCeilingUSD:results.estimatedCostCeilingUSD??null},null,2));return;
  }
  const estimate=planBudget(selected.length,manifest.budgetUSD,manifest.maxCostPerRequestUSD);
  const root=await realpath(dirname(resolve(manifestPath)));
  const files=[];
  for(const row of selected){
    const path=await realpath(resolve(root,row.audio)), rel=relative(root,path);
    if(isAbsolute(row.audio)||rel.startsWith("..")||isAbsolute(rel))throw Error("Audio must reside within manifest directory");
    if((await stat(path)).size>44+30*32000)throw Error("Audio exceeds benchmark size limit");
    const wav=await readFile(path);files.push({id:row.id,wav,seconds:wavSeconds(wav)});
  }
  console.log(JSON.stringify({items:files.length,seconds:files.reduce((a,x)=>a+x.seconds,0),requests:files.length*3,estimatedCostCeilingUSD:estimate,network:command==="run"}));
  if(command==="plan")return;
  if(!outputPath||manifest.consent?.allowExternalProcessing!==true||!PROVIDERS.every(p=>manifest.consent.providers?.includes(p)))throw Error("Explicit consent to all providers and dedicated results path required");
  // Check all credentials before making any calls, no partial surprise spend.
  for(const p of PROVIDERS)providerRequest(p,files[0].wav,process.env);
  // Reserve output before calling APIs. Do not overwrite another result.
  await writeFile(outputPath,JSON.stringify({schemaVersion:1,models:MODELS,estimatedCostCeilingUSD:estimate,items:[]}),{flag:"wx",mode:0o600});
  const result={schemaVersion:1,models:MODELS,estimatedCostCeilingUSD:estimate,estimatedAttemptedCeilingUSD:0,items:[]};
  for(const f of files){
    const item={id:f.id,seconds:f.seconds,providers:{}};result.items.push(item);
    for(const p of PROVIDERS){
      result.estimatedAttemptedCeilingUSD+=manifest.maxCostPerRequestUSD[p];
      item.providers[p]=await transcribe(p,f.wav); // no retries, no references sent
      await writeFile(outputPath,JSON.stringify(result,null,2),{mode:0o600});
      if([401,403,429].includes(item.providers[p].httpStatus))throw Error("Provider refused credentials/quota; stopped with partial results.");
    }
  }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  main(process.argv.slice(2)).catch(e=>{console.error(e.message);process.exitCode=1;});
}
