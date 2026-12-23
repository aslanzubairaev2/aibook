"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Check, ChevronRight, Delete, MousePointerClick, Puzzle, X } from "lucide-react";
import { SpeakButton } from "@/components/ui/SpeakButton";
import { flushTrainingEvents, logTrainingEvent, newId } from "@/lib/training/client";
import { REFLEXIVE_FORMS, SUBJECTS, checkReflexiveBuild, checkReflexiveTap, reflexiveCycle, reflexiveRepeat,
  type ReflexiveCheck, type ReflexiveLevel, type ReflexiveMode } from "@/lib/reflexives/tasks";
import { reflexiveEvent } from "@/lib/reflexives/record";

function elapsedSince(start: number): number { return Date.now() - start; }
const LABEL = { tap: "Быстрый выбор", build: "Сборка предложения" };
export function ReflexiveView({ onBack }: { onBack: () => void }) {
  const [mode, setMode] = useState<ReflexiveMode | null>(null);
  const [level, setLevel] = useState<ReflexiveLevel>("simple");
  if (mode) return <ReflexiveFlow mode={mode} level={level} onExit={() => setMode(null)} />;
  return (
    <section className="screen practice-view">
      <Header eyebrow="Практика" title="Возвратные местоимения" onBack={onBack} />
      <div className="practice-list">
        <div className="verb-quiz-card">
          <div className="pron-setting">
            <h2>Akkusativ · sich treffen, sich ausruhen</h2>
            <p className="pron-rule">Выберите сложность. Учимся ставить местоимение, которое относится к самому подлежащему.</p>
            <div className="pron-bank" role="group" aria-label="Сложность">
              <button type="button" className={`pron-chip${level === "simple" ? " placed" : ""}`} aria-pressed={level === "simple"} onClick={() => setLevel("simple")}>Простые фразы</button>
              <button type="button" className={`pron-chip${level === "mixed" ? " placed" : ""}`} aria-pressed={level === "mixed"} onClick={() => setLevel("mixed")}>Время и вопросы</button>
            </div>
          </div>
          <details className="pron-setting">
            <summary>Шпаргалка: mich, dich, sich…</summary>
            <ul className="pron-summary-parts">
              {SUBJECTS.map((s) => <li key={s.id}><span>{s.nom} {s.id === "sie_sg" ? "(она)" : s.id === "sie_pl" ? "(они)" : s.id === "Sie" ? "(вежливо)" : ""}</span><b>{s.reflexive}</b></li>)}
            </ul>
            <p className="pron-rule">Сейчас только Akkusativ; формы mir и dir относятся к другой теме.</p>
          </details>
        </div>
        <button type="button" className="action-card pronouns glass-card" onClick={() => setMode("tap")}>
          <span className="action-card-icon"><MousePointerClick size={24} /></span>
          <span><span className="action-card-label">Быстрый выбор</span><strong className="action-card-title">Ich treffe … mit Anna.</strong><span className="action-card-sub">Нажмите правильное возвратное местоимение</span></span>
          <ChevronRight className="action-card-arrow" size={20} />
        </button>
        <button type="button" className="action-card pronouns glass-card" onClick={() => setMode("build")}>
          <span className="action-card-icon"><Puzzle size={24} /></span>
          <span><span className="action-card-label">Сборка предложения</span><strong className="action-card-title">Мы отдыхаем.</strong><span className="action-card-sub">Соберите немецкую фразу из слов; есть лишние варианты</span></span>
          <ChevronRight className="action-card-arrow" size={20} />
        </button>
      </div>
    </section>
  );
}

function Header({ eyebrow, title, onBack }: { eyebrow: string; title: string; onBack: () => void }) {
  return <header className="screen-header">
    <button type="button" className="icon-btn" onClick={onBack} aria-label="Назад"><ArrowLeft size={20} /></button>
    <div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1></div>
  </header>;
}

/** Same flow as the personal pronouns: automatic advance on a correct answer,
 * deliberate pause on a mistake, undo while building, a summary on exit. */
function ReflexiveFlow({ mode, level, onExit }: { mode: ReflexiveMode; level: ReflexiveLevel; onExit: () => void }) {
  const [sessionId] = useState(newId);
  const [tasks, setTasks] = useState(() => reflexiveCycle(level));
  const [index, setIndex] = useState(0);
  const [placed, setPlaced] = useState<number[]>([]);
  const [choice, setChoice] = useState("");
  const [result, setResult] = useState<ReflexiveCheck | null>(null);
  const [score, setScore] = useState({ right: 0, total: 0, streak: 0 });
  const [showSummary, setShowSummary] = useState(false);
  const timer = useRef<number | null>(null);
  const settled = useRef(false);
  const shownAt = useRef(0);

  const task = tasks[index];
  useEffect(() => { shownAt.current = Date.now(); }, [index]);
  useEffect(() => () => { if (timer.current !== null) window.clearTimeout(timer.current); }, []);

  function next() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    // Maintain a bounded queue over indefinite practice; extend just before
    // the end, retaining nearby delayed repeats.
    setTasks((list) => index >= list.length - 2 ? [...list.slice(index), ...reflexiveCycle(level)] : list);
    setIndex((i) => i >= tasks.length - 2 ? 1 : i + 1);
    setPlaced([]); setChoice(""); setResult(null);
    settled.current = false;

  }
  function finish(check: ReflexiveCheck, skipped = false) {
    if (settled.current) return;
    settled.current = true;
    logTrainingEvent(reflexiveEvent(task, mode, sessionId, check, elapsedSince(shownAt.current), skipped));
    setResult(check);
    setScore((s) => ({ total: s.total + 1, right: s.right + Number(check.correct), streak: check.correct ? s.streak + 1 : 0 }));
    if (check.correct) timer.current = window.setTimeout(next, 650);
    else if (!task.repeatOf) {
      // One delayed repeat per mistake; a repeat cannot spawn further repeats.
      const repeat = reflexiveRepeat(task);
      setTasks((list) => {
        const updated = [...list];
        updated.splice(Math.min(index + 4, list.length), 0, repeat);
        return updated;
      });
    }
  }
  function tap(word: string) {
    if (settled.current) return;
    setChoice(word);
    finish(checkReflexiveTap(task, word));
  }
  function place(bankIndex: number) {
    if (settled.current || placed.includes(bankIndex)) return;
    const updated = [...placed, bankIndex];
    setPlaced(updated);
    if (updated.length === task.tokens.length) finish(checkReflexiveBuild(task, updated.map((i) => task.bank[i])));
  }
  function leave() {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    void flushTrainingEvents();
    if (score.total) setShowSummary(true);
    else onExit();
  }
  if (showSummary) return <section className="screen verbs-view verb-quiz">
    <Header title="Итог" eyebrow={LABEL[mode]} onBack={onExit} />
    <div className="verb-quiz-summary">
      <strong>Верно: {score.right} из {score.total}</strong>
      <p className="verb-quiz-translation">Результаты выбора и сборки сохраняются отдельно в истории.</p>
      <button type="button" className="primary-btn" onClick={onExit}>Готово</button>
    </div>
  </section>;
  return <section className="screen verbs-view verb-quiz pron-flow">
    <Header title={`${score.right} / ${score.total}`} eyebrow={LABEL[mode] + (score.streak >= 3 ? ` · подряд ${score.streak}` : "")} onBack={leave} />
    <div className="verb-quiz-card">
      {task.repeatOf && <p className="pron-tag">Повторяем местоимение</p>}
      <p className="verb-quiz-phrase-prompt">{task.prompt}</p>
      {task.note && <p className="pron-notes">{task.note}</p>}
      {mode === "tap" ? <>
        <p className="pron-frame pron-frame-big">
          {task.tokens.map((w, i) => <span key={i}>{i === task.reflexiveIndex
            ? <span className={`pron-slot${choice ? " filled" : ""}${result ? result.correct ? " right" : " wrong" : ""}`}>{choice || "…"}</span>
            : i === 0 ? w[0].toUpperCase() + w.slice(1) : w}{i === task.tokens.length - 1 ? task.punctuation : ""}</span>)}
        </p>
        {!result && <div className="pron-bank" role="group" aria-label="Возвратные местоимения">{REFLEXIVE_FORMS.map((w) =>
          <button type="button" key={w} className="pron-chip" onClick={() => tap(w)}>{w}</button>)}</div>}
      </> : <>
        <div className={`pron-build-line${result ? result.correct ? " right" : " wrong" : ""}`} aria-label="Собранное предложение">
          {!placed.length && <span className="pron-build-placeholder">Нажимайте слова по порядку</span>}
          {placed.map((bankIndex, pos) => {const w = task.bank[bankIndex]; return <button type="button" key={bankIndex} className="pron-chip placed" disabled={!!result} onClick={() => setPlaced((p) => p.filter((_, n) => n !== pos))}>{pos === 0 ? w[0].toUpperCase() + w.slice(1) : w}</button>;})}
          {placed.length === task.tokens.length && <span>{task.punctuation}</span>}
        </div>
        {!result && <div className="pron-bank" aria-label="Слова для сборки">
          {task.bank.map((w, i) => <button type="button" key={i} className="pron-chip" disabled={placed.includes(i)} onClick={() => place(i)}>{w}</button>)}
          {!!placed.length && <button type="button" className="pron-chip pron-chip-undo" aria-label="Убрать последнее слово" onClick={() => setPlaced((p) => p.slice(0, -1))}><Delete size={16} /></button>}
        </div>}
      </>}
      {!result && <button className="secondary-btn" type="button" onClick={() => finish({ correct: false, reflexiveCorrect: false, feedback: `${task.subject.nom} → ${task.subject.reflexive}`, answer: "" }, true)}>Не знаю</button>}
      {result && <div className={`pron-feedback ${result.correct ? "correct" : "incorrect"}`} role="status">
        <strong className="pron-verdict">{result.correct ? <Check size={16} /> : <X size={16} />}{result.correct ? "Верно" : result.feedback}</strong>
        <p className="pron-expected">{result.correct && mode === "build" ? result.answer : task.expected}<SpeakButton text={result.correct && mode === "build" ? result.answer : task.expected} lang="de" size={15} /></p>
        {!result.correct && <button type="button" className="primary-btn" onClick={next}>Дальше</button>}
      </div>}
    </div>
  </section>;
}
