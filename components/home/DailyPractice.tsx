"use client";
import { useEffect,useState } from "react";
import { BookOpenCheck, CheckCircle2, RefreshCw, ChevronRight } from "lucide-react";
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
 const independent=items.filter(i=>i.outcome==="correct"&&i.response_mode!=="quick").length;
 const feedbackClass=feedback?.outcome==="correct"?"is-correct":feedback?.outcome==="assisted"?"is-partial":"is-incorrect";
 return (
  <section className="today-plan daily-practice" aria-labelledby="daily-practice-heading">
   <header className="daily-practice-head">
    <span className="today-plan-icon"><BookOpenCheck size={19} aria-hidden="true" /></span>
    <div className="daily-practice-heading">
     <h2 id="daily-practice-heading">Что повторить сегодня</h2>
     <p>10–15 минут · ошибки из уроков и практики</p>
    </div>
    <button type="button" className="asm-btn daily-practice-refresh" aria-label="Обновить план занятий" title="Обновить план занятий" disabled={pending||!!feedback||!!answer} onClick={()=>{setQuick(false);setReload(x=>x+1)}}>
     <RefreshCw size={17} aria-hidden="true" />
    </button>
   </header>
   <div className="daily-practice-body">
    {failed ? (
     <div className="daily-practice-empty" role="status">
      <p>План недоступен. Попробуй загрузить его ещё раз.</p>
      <button type="button" className="asm-btn" onClick={()=>{setFailed(false);setReload(x=>x+1)}}>Повторить загрузку</button>
     </div>
    ) : !plan ? (
     <p className="daily-practice-empty" role="status">Загрузка плана…</p>
    ) : items.length===0 ? (
     <div className="daily-practice-empty" role="status">
      <strong>Сегодня пока нечего повторять</strong>
      <p>После урока здесь появятся короткие задания на твои ошибки. Старые карточки остаются в тренажёрах ниже.</p>
     </div>
    ) : (
     <>
      <div className="daily-practice-progress">
       <div className="daily-practice-progress-line">
        <span>Выполнено <strong>{done} / {items.length}</strong></span>
        <span>Самостоятельно: <strong>{independent}</strong></span>
       </div>
       <div className="asm-progress" role="progressbar" aria-label="Выполнено заданий" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}><span style={{width:100*done/items.length+"%"}} /></div>
      </div>
      {feedback ? (
       <div className={"asm-feedback daily-practice-feedback "+feedbackClass} role="status">
        <strong className="asm-feedback-head">{feedback.outcome==="correct"?"Верно!":feedback.outcome==="assisted"?"Ответ с подсказкой":"Пока не получилось."}</strong>
        <p className="daily-practice-expected" lang="de">{feedback.expected}</p>
        <div className="asm-item-actions"><button type="button" className="asm-btn asm-btn-primary" onClick={()=>{setFeedback(null);setAnswer("");setQuick(false);setReload(x=>x+1)}}>Дальше <ChevronRight size={17} aria-hidden="true" /></button></div>
       </div>
      ) : task ? (
       <form className="daily-practice-task" onSubmit={e=>{e.preventDefault();void submit()}}>
        <div className="daily-practice-focus"><span>{task.label}</span><span>{task.reason}</span></div>
        {quick && task.options ? <p className="daily-practice-prompt" id="daily-prompt">{task.prompt}</p> : <label className="daily-practice-prompt" htmlFor="daily-answer">{task.prompt}</label>}
        {task.options&&(
         <div className="daily-practice-modes" role="group" aria-label="Режим ответа">
          <button type="button" className={"asm-block"+(!quick?" is-active":"")} aria-pressed={!quick} disabled={pending} onClick={()=>{setQuick(false)}}>Письменно</button>
          <button type="button" className={"asm-block"+(quick?" is-active":"")} aria-pressed={quick} disabled={pending} onClick={()=>{setQuick(true);setAnswer("")}}>Быстрый выбор</button>
         </div>
        )}
        {quick&&task.options?(
         <div className="asm-options" role="group" aria-labelledby="daily-prompt">
          {task.options.map(option=><button type="button" className="asm-option" key={option} disabled={pending} lang="de" onClick={()=>void submit(false,option)}><span className="asm-option-mark" aria-hidden="true" />{option}</button>)}
         </div>
        ):(
         <input className="asm-input" name="answer" id="daily-answer" value={answer} onChange={e=>setAnswer(e.target.value)} autoComplete="off" autoCorrect="off" spellCheck={false} disabled={pending} placeholder="Ответ по-немецки…" lang="de"/>
        )}
        <div className="asm-item-actions daily-practice-actions">
         {!quick&&<button type="submit" className="asm-btn asm-btn-primary" disabled={pending||!answer.trim()}>{pending?"Проверяем…":"Проверить"}</button>}
         <button type="button" className="asm-btn" disabled={pending} onClick={()=>void submit(true)}>Показать ответ</button>
        </div>
        {requestError&&<p className="asm-status is-wrong" role="alert">Ответ не сохранился. Попробуй ещё раз.</p>}
       </form>
      ):(
       <div className="daily-practice-empty daily-practice-complete" role="status">
        <CheckCircle2 size={26} aria-hidden="true" />
        <div><strong>На сегодня всё!</strong><p>Следующая проверка по результатам — завтра или позже.</p></div>
       </div>
      )}
     </>
    )}
   </div>
  </section>
 );
}
