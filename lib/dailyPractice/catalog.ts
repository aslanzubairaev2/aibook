// Short, checked German A1 chunks. The prompt specifies the exact fragment to type.
export const FOCUS = {
  possessive_nom: {label:"Притяжательные: кто?", drills:[
    ["Её брат", "ihr Bruder"], ["Ваш отец (несколько друзей)", "euer Vater"], ["Их мать", "ihre Mutter"], ["Наш ребёнок", "unser Kind"], ["Его сестра", "seine Schwester"], ["Ваши дети (несколько друзей)", "eure Kinder"]]},
  possessive_acc: {label:"Притяжательные: кого?", drills:[
    ["Ich sehe ... (её отца)", "ihren Vater"], ["Ich besuche ... (его брата)", "seinen Bruder"], ["Für ... (вашего брата, несколько друзей)", "euren Bruder"], ["Ich sehe ... (их детей)", "ihre Kinder"], ["Ich frage ... (твою сестру)", "deine Schwester"], ["Ich höre ... (нашего сына)", "unseren Sohn"]]},
  possessive_dat: {label:"Притяжательные: с кем?", drills:[
    ["С её отцом", "mit ihrem Vater"], ["С их матерью", "mit ihrer Mutter"], ["С вашим братом (несколько друзей)", "mit eurem Bruder"], ["С нашей сестрой", "mit unserer Schwester"], ["С его ребёнком", "mit seinem Kind"], ["К твоему брату", "zu deinem Bruder"]]},
  possessive_plural_dat: {label:"Dativ во множественном числе", drills:[
    ["С их детьми", "mit ihren Kindern"], ["С вашими родителями (несколько друзей)", "mit euren Eltern"], ["С её братьями", "mit ihren Brüdern"], ["К нашим друзьям", "zu unseren Freunden"], ["С его дочерьми", "mit seinen Töchtern"], ["С твоими сёстрами", "mit deinen Schwestern"]]},
  reflexive: {label:"Возвратные местоимения", drills:[
    ["Я отдыхаю: Ich ruhe ___ aus.", "mich"], ["Мы встречаемся: Wir treffen ___.", "uns"], ["Ты отдыхаешь: Du ruhst ___ aus.", "dich"], ["Она встречается: Sie trifft ___ mit Anna.", "sich"], ["Вы отдыхаете (несколько друзей): Ihr ruht ___ aus.", "euch"], ["Мы отдыхаем: Wir ruhen ___ aus.", "uns"]]},
  personal_pronouns: {label:"Личные местоимения", drills:[
    ["Я вижу его: Ich sehe ___.", "ihn"], ["Я помогаю ему: Ich helfe ___.", "ihm"], ["Я вижу тебя: Ich sehe ___.", "dich"], ["С ней: mit ___", "ihr"], ["Я звоню вам (несколько друзей): Ich rufe ___ an.", "euch"], ["Он помогает нам: Er hilft ___.", "uns"]]},
  prepositions: {label:"Глаголы и предлоги", drills:[
    ["Я жду отца: Ich warte ___ meinen Vater.", "auf"], ["Я говорю с другом: Ich spreche ___ meinem Freund.", "mit"], ["Мы говорим о работе: Wir sprechen ___ die Arbeit.", "über"], ["К врачу (в единственном числе): ___ Arzt", "zum"], ["У сестры: ___ meiner Schwester", "bei"], ["После работы: ___ der Arbeit", "nach"]]},
  verb_case: {label:"Глагол и падеж", drills:[
    ["Ich helfe ... (моему брату)", "meinem Bruder"], ["Ich rufe ... an (твоего отца)", "deinen Vater"], ["Ich danke ... (их матери)", "ihrer Mutter"], ["Ich frage ... (мою сестру)", "meine Schwester"], ["Ich antworte ... (его родителям)", "seinen Eltern"], ["Ich warte auf ... (вашего сына, несколько друзей)", "euren Sohn"]]},
  perfekt: {label:"Прошедшее время", drills:[
    ["Причастие от helfen", "geholfen"], ["Причастие от sprechen", "gesprochen"], ["Причастие от fragen", "gefragt"], ["Причастие от kaufen", "gekauft"], ["Причастие от bleiben", "geblieben"], ["Причастие от gehen", "gegangen"]]},
  v2: {label:"Порядок слов", drills:[
    ["Сегодня я работаю.", "Heute arbeite ich"], ["Завтра мы едем.", "Morgen fahren wir"], ["Вчера я был дома.", "Gestern war ich zu Hause"], ["Сегодня она говорит.", "Heute spricht sie"], ["После работы мы отдыхаем.", "Nach der Arbeit ruhen wir uns aus"], ["Завтра я звоню.", "Morgen rufe ich an"]]},
  sein_past: {label:"sein в прошлом", drills:[
    ["Я был: Ich ___", "war"], ["Мы были: Wir ___", "waren"], ["Она была: Sie ___", "war"], ["Ты был: Du ___", "warst"], ["Вы были (несколько друзей): Ihr ___", "wart"], ["Они были: Sie ___", "waren"]]},
} as const;
export type Focus = keyof typeof FOCUS;
export const FOCUS_IDS = Object.keys(FOCUS) as Focus[];
export function isFocus(v: unknown): v is Focus { return typeof v === "string" && Object.hasOwn(FOCUS,v); }
export function normalizeAnswer(s: string) { return s.normalize("NFC").trim().toLocaleLowerCase("de").replace(/[.!?]+$/, "").replace(/\s+/g," "); }
export function exercise(focus: Focus, day: string, slot: number) {
  const d = Math.floor(Date.parse(day+"T00:00:00Z")/86400000);
  const items = FOCUS[focus].drills;
  const idx = ((d*2+slot)%items.length+items.length)%items.length;
  const [prompt, answer] = items[idx];
  return {focus,slot,prompt,answer};
}

// Choice is recognition practice, never evidence of independent production.
export function choiceOptions(focus:Focus, day:string, slot:number):string[] | null {
  const {answer}=exercise(focus,day,slot);
  let alternatives:string[];
  if(focus==="reflexive") alternatives=["mich","dich","sich","uns","euch"];
  else if(focus==="personal_pronouns") alternatives=["ihn","ihm","ihr","dich","euch","uns","sie"];
  else if(focus==="prepositions") alternatives=["auf","mit","über","zum","bei","nach"];
  else if(focus==="sein_past") alternatives=["war","waren","warst","wart"];
  else if(focus.startsWith("possessive_")||focus==="verb_case"){
    const match=answer.match(/^(?:(mit|zu) )?(\S+) (.+)$/);
    if(!match)return null;
    const [,prep,determiner,noun]=match;
    const stem=determiner.match(/^(mein|dein|sein|ihr|unser|eur|euer)/)?.[0];
    if(!stem)return null;
    const forms=stem==="eur"||stem==="euer"?["euer","eure","euren","eurem","eurer"]:[stem,stem+"e",stem+"en",stem+"em",stem+"er"];
    alternatives=forms.map(form=>[prep,form,noun].filter(Boolean).join(" "));
  } else return null;
  const seed=Math.floor(Date.parse(day+"T00:00:00Z")/86400000)+slot;
  const distractors=alternatives.filter(x=>normalizeAnswer(x)!==normalizeAnswer(answer));
  const options=[answer,...Array.from({length:Math.min(3,distractors.length)},(_,i)=>distractors[((seed+i)%distractors.length+distractors.length)%distractors.length])];
  const shift=((seed%options.length)+options.length)%options.length;
  return [...options.slice(shift),...options.slice(0,shift)];
}