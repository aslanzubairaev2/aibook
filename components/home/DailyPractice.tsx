"use client";
import { useEffect,useState } from "react";
import { useAuth } from "@/lib/auth/useAuth";
import { sbAuthHeaders } from "@/lib/db/supabase";
import type { Focus } from "@/lib/dailyPractice/catalog";
type Item={slot:number;prompt:string;outcome:string|null;options:string[]|null;response_mode:"written"|"quick"|null};
type Plan={day:string;groups:{focus:Focus;label:string;reason:string;items:Item[]}[]};
const zone=()=>Intl.DateTimeFormat().resolvedOptions().timeZone;
export function DailyPractice(){
 const {user}=useAuth();
 return user ? <DailyPracticeForUser key={user.id} userId={user.id} /> : null;
}
function DailyPracticeForUser({userId}:{userId:string}){
 const [plan,setPlan]=useState<Plan|null>(null);
 const [failed,setFailed]=useState(false);
 const [answer,setAnswer]=useState("");
 const [quick,setQuick]=useState(false);
 const [pending,setPending]=useState(false);
 const [feedback,setFeedback]=useState<{outcome:string;expected:string}|null>(null);
 const [requestError,setRequestError]=useState(false);
 const [reload,setReload]=useState(0);
 useEffect(()=>{
   let cancelled=false;
   void (async()=>{try{const r=await fetch("/api/daily-practice?zone="+encodeURIComponent(zone()),{headers:await sbAuthHeaders(),cache:"no-store"}); if(!r.ok)throw Error();const p=await r.json();if(!cancelled){setPlan(p);setFailed(false)}}catch{if(!cancelled)setFailed(true)}})();
   return ()=>{cancelled=true};
 },[userId,reload]);
 const items=plan?.groups.flatMap(g=>g.items.map(i=>({...i,focus:g.focus,label:g.label,reason:g.reason})))??[];
 const task=items.find(i=>i.outcome===null);
 const done=items.filter(i=>i.outcome!==null).length;
 async function submit(assisted=false,selected=answer){
   if(!task||!plan||pending||(!assisted&&!selected.trim()))return;
   setPending(true);setRequestError(false);
   try{
    const r=await fetch("/api/daily-practice",{method:"POST",headers:{...await sbAuthHeaders(),"Content-Type":"application/json"},body:JSON.stringify({zone:zone(),day:plan.day,focus:task.focus,slot:task.slot,answer:selected,assisted,response_mode:quick?"quick":"written"})});
    if(!r.ok)throw Error();const f=await r.json();setFeedback(f);
    setPlan({...plan,groups:plan.groups.map(g=>g.focus!==task.focus?g:{...g,items:g.items.map(i=>i.slot===task.slot?{...i,outcome:f.outcome,response_mode:f.response_mode}:i)})});
   }catch{setRequestError(true)}finally{setPending(false)}
 }
 return <section className="asm-home daily-practice" aria-label="Что повторить сегодня" style={{padding:16,marginBottom:16}}>
  <h2 className="asm-home-title">Что повторить сегодня <button type="button" className="asm-home-all" disabled={pending||!!feedback||!!answer} onClick={()=>setReload(x=>x+1)}>Обновить</button></h2>
  <p className="asm-muted">10–15 минут · ошибки из уроков и практики, без всей очереди слов.</p>
  {failed?<><p role="status">План недоступен.</p><button type="button" onClick={()=>{setFailed(false);setReload(x=>x+1)}}>Повторить загрузку</button></>:!plan?<p role="status">Загрузка…</p>:items.length===0?<p>Пока нет ошибок для повторения. После урока здесь появятся короткие задания.</p>:<>
   <p>{done} / {items.length} · {items.filter(i=>i.outcome==="correct"&&i.response_mode!=="quick").length} самостоятельно верно</p>
   {feedback?<div role="status"><p>{feedback.outcome==="correct"?"Верно!":feedback.outcome==="assisted"?"Ответ с подсказкой":"Пока не получилось."}</p><strong>{feedback.expected}</strong><p><button type="button" onClick={()=>{setFeedback(null);setAnswer("");setQuick(false);setReload(x=>x+1)}}>Дальше</button></p></div>:
     task?<form onSubmit={e=>{e.preventDefault();void submit()}}>
       <p className="asm-muted">{task.label} · {task.reason}</p><label htmlFor="daily-answer" style={{display:"block",fontWeight:600,marginBottom:8}}>{task.prompt}</label>
       {task.options&&<button type="button" disabled={pending} onClick={()=>{setQuick(x=>!x);setAnswer("")}}>{quick?"Написать ответ":"Быстрый выбор"}</button>}
       {quick&&task.options?<div style={{display:"grid",gap:8,marginTop:8}}>{task.options.map(option=><button type="button" key={option} disabled={pending} onClick={()=>void submit(false,option)}>{option}</button>)}</div>:<input id="daily-answer" value={answer} onChange={e=>setAnswer(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} disabled={pending} placeholder="Ответ по-немецки" style={{width:"100%",padding:12,border:"1px solid currentColor",borderRadius:8,background:"transparent",color:"inherit",boxSizing:"border-box"}}/>}
       <div style={{display:"flex",gap:12,flexWrap:"wrap",paddingTop:12}}><button type="submit" disabled={pending||quick||!answer.trim()}>Проверить</button><button type="button" disabled={pending} onClick={()=>void submit(true)}>Показать ответ</button></div>
       {requestError&&<p role="alert">Ответ не подтверждён. Попробуйте снова.</p>}
     </form>:<p role="status">На сегодня всё. Следующая проверка по результатам — завтра или позже.</p>}
  </>}
 </section>
}
