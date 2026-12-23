/** A small, rule-based A1 trainer. Every sentence uses an accusative reflexive
 * pronoun (not an object referring to someone else). No AI calls or guessing. */
export const REFLEXIVE_FORMS = ["mich", "dich", "sich", "uns", "euch"] as const;
export type Reflexive = typeof REFLEXIVE_FORMS[number];
export type ReflexiveMode = "tap" | "build";
export type ReflexiveLevel = "simple" | "mixed";
export const SUBJECTS = [
  { id: "ich", nom: "ich", reflexive: "mich", ru: "Я", rest: ["ruhe", "отдыхаю"], meet: ["treffe", "встречаюсь"] },
  { id: "du", nom: "du", reflexive: "dich", ru: "Ты", rest: ["ruhst", "отдыхаешь"], meet: ["triffst", "встречаешься"] },
  { id: "er", nom: "er", reflexive: "sich", ru: "Он", rest: ["ruht", "отдыхает"], meet: ["trifft", "встречается"] },
  { id: "sie_sg", nom: "sie", reflexive: "sich", ru: "Она", rest: ["ruht", "отдыхает"], meet: ["trifft", "встречается"] },
  { id: "es", nom: "es", reflexive: "sich", ru: "Ребёнок", rest: ["ruht", "отдыхает"], meet: ["trifft", "встречается"] },
  { id: "wir", nom: "wir", reflexive: "uns", ru: "Мы", rest: ["ruhen", "отдыхаем"], meet: ["treffen", "встречаемся"] },
  { id: "ihr", nom: "ihr", reflexive: "euch", ru: "Вы", rest: ["ruht", "отдыхаете"], meet: ["trefft", "встречаетесь"] },
  { id: "sie_pl", nom: "sie", reflexive: "sich", ru: "Они", rest: ["ruhen", "отдыхают"], meet: ["treffen", "встречаются"] },
  { id: "Sie", nom: "Sie", reflexive: "sich", ru: "Вы", rest: ["ruhen", "отдыхаете"], meet: ["treffen", "встречаетесь"] },
] as const;
type Subject = typeof SUBJECTS[number];
export type Shape = "statement" | "time" | "question";
export type ReflexiveTask = {
  key: string;
  subject: Subject;
  verb: "rest" | "meet";
  shape: Shape;
  prompt: string;
  note?: string;
  tokens: string[];
  accepted: string[][];
  expected: string;
  reflexiveIndex: number;
  punctuation: "." | "?";
  bank: string[];
  repeatOf?: string;
};

const cap = (text: string) => text[0].toUpperCase() + text.slice(1);
export const formatSentence = (words: readonly string[], punctuation: "." | "?" = ".") =>
  words.map((w, index) => index === 0 ? cap(w) : w).join(" ") + punctuation;
function shuffle<T>(values: readonly T[], random: () => number): T[] {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function makeReflexiveTask(subject: Subject, verb: "rest" | "meet", shape: Shape, random: () => number = Math.random): ReflexiveTask {
  const [finite, russian] = subject[verb];
  const tail = verb === "rest" ? ["aus"] : ["mit", "Anna"];
  const suffix = verb === "rest" ? "" : " с Анной";
  const core = [subject.nom, finite, subject.reflexive];
  const tokens = shape === "statement" ? [...core, ...tail]
    : shape === "time" ? ["heute", finite, subject.nom, subject.reflexive, ...tail]
    : [finite, subject.nom, subject.reflexive, "heute", ...tail];
  const prompt = shape === "statement" ? `${subject.ru} ${russian}${suffix}.`
    : shape === "time" ? `Сегодня ${subject.ru.toLowerCase()} ${russian}${suffix}.`
    : `${subject.ru} сегодня ${russian}${suffix}?`;
  const note = subject.id === "ihr" ? "«Вы» — несколько знакомых"
    : subject.id === "Sie" ? "«Вы» — вежливое обращение"
    : subject.id === "es" ? "Используйте местоимение для das Kind (es)" : undefined;
  const punctuation = shape === "question" ? "?" : ".";
  // With the same given words, the other neutral placement of 'heute' is
  // equally correct. Also accept after the prepositional phrase in a
  // statement/question (not after the separated prefix of ausruhen).
  const accepted = [tokens];
  if (shape === "time") {
    accepted.push([...core, "heute", ...tail]);
    if (verb === "meet") accepted.push([...core, ...tail, "heute"]);
  }
  if (shape === "question" && verb === "meet") accepted.push([finite, subject.nom, subject.reflexive, ...tail, "heute"]);
  const wrongForm = shuffle(REFLEXIVE_FORMS.filter((f) => f !== subject.reflexive), random)[0];
  const wrongVerb = shuffle([...new Set(SUBJECTS.map((s) => s[verb][0]))].filter((f) => f !== finite), random)[0];
  const bank = shuffle([...tokens, wrongForm, wrongVerb], random);
  return { key: `${subject.id}:${verb}:${shape}`, subject, verb, shape, prompt, note, tokens, accepted,
    expected: formatSentence(tokens, punctuation), reflexiveIndex: tokens.indexOf(subject.reflexive), punctuation, bank };
}

/** Every cycle covers all nine persons before a second cycle starts. */
export function reflexiveCycle(level: ReflexiveLevel, random: () => number = Math.random): ReflexiveTask[] {
  const people = shuffle(SUBJECTS, random);
  const shapes: Shape[] = level === "simple" ? ["statement"] : ["statement", "time", "question"];
  return people.map((s) => makeReflexiveTask(s, s.id === "es" || random() < 0.5 ? "rest" : "meet", shapes[Math.floor(random() * shapes.length)], random));
}
export function reflexiveRepeat(task: ReflexiveTask, random: () => number = Math.random): ReflexiveTask {
  // Same grammatical person on a fresh verb where possible.
  const verb = task.subject.id === "es" ? "rest" : task.verb === "meet" ? "rest" : "meet";
  return { ...makeReflexiveTask(task.subject, verb, task.shape, random), repeatOf: task.key };
}
export type ReflexiveCheck = { correct: boolean; reflexiveCorrect: boolean; feedback: string; answer: string };
export function checkReflexiveTap(task: ReflexiveTask, answer: string): ReflexiveCheck {
  const correct = answer === task.subject.reflexive;
  return { correct, reflexiveCorrect: correct, feedback: correct ? "Верно" : `${task.subject.nom} → ${task.subject.reflexive}, не ${answer}.`, answer };
}
export function checkReflexiveBuild(task: ReflexiveTask, answer: string[]): ReflexiveCheck {
  const correct = task.accepted.some((variant) => variant.length === answer.length && variant.every((word, i) => word === answer[i]));
  const reflexiveCorrect = answer.includes(task.subject.reflexive)
    && REFLEXIVE_FORMS.filter((f) => f !== task.subject.reflexive).every((f) => !answer.includes(f));
  return { correct, reflexiveCorrect, answer: formatSentence(answer, task.punctuation),
    feedback: correct ? "Верно" : !reflexiveCorrect
      ? `${task.subject.nom} → ${task.subject.reflexive}. Возвратное местоимение относится к подлежащему.`
      : "Местоимение верно. Проверьте форму глагола и порядок слов." };
}
