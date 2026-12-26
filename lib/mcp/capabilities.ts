// What a connected agent can do with aibook, written down once.
//
// An outside agent only ever learns about this app from three places: the
// `instructions` returned by initialize, the tool list, and whatever a tool
// itself says back. Clients differ in which of those they actually show the
// model — ChatGPT's connector UI drops `instructions`, some CLIs never fetch
// resources — so the same map of the app is served through all of them, built
// from this one description instead of being retyped per surface.
//
// English prose, Russian trigger phrases: the model reads the former, the
// learner speaks the latter.

export type CapabilityArea = {
  /** Short name of the area, as the learner would think of it. */
  area: string;
  /** What this part of the app is, in one or two sentences. */
  summary: string;
  /** Tools that belong to it, in the order an agent would use them. */
  tools: string[];
  /** Things the learner actually says that should lead here. */
  say: string[];
};

export const CAPABILITY_AREAS: CapabilityArea[] = [
  {
    area: "Daily personal practice",
    summary: "After a real lesson, submit_daily_lesson stores only structured observed errors and different kinds of evidence. A bounded home practice queue uses recent trainer errors and teacher observations, with repeated retrieval over days. Get_daily_practice reads the current queue. No deck resets; do not record agent test activity as student data.",
    tools: ["submit_daily_lesson", "get_daily_practice"],
    say: ["Что повторить сегодня?", "Закрепи ошибки после урока"],
  },
  {
    area: "Overview & discovery",
    summary:
      "Where to start. get_overview is the learner's state in one call — languages, deck size, dictionary size, lessons, reading progress. get_capabilities is this map, if you need it again mid-conversation. get_action_history is what this connection has actually changed so far — every add/create/update/delete call, most recent first — useful for checking what you already did before doing it again, or for showing the learner an audit trail.",
    tools: ["get_overview", "get_capabilities", "get_action_history"],
    say: ["«что у меня в приложении?»", "«покажи мой прогресс»", "«что ты уже поменял?»", "«покажи историю изменений»"],
  },
  {
    area: "Flashcards (spaced repetition)",
    summary:
      "The learner's FSRS deck («Повторение»). Each card is trained in three independent directions — recognition (see the German, recall the meaning), recall (see the meaning, produce the German) and listening (hear it) — each with its own schedule, so a word can be solid in one direction and shaky in another, and a deck of 100 words is 300 prompts. The app has a second trainer beside it («Активно», a written test), but that one keeps its record on the learner's device and is invisible here.",
    tools: ["list_flashcards", "add_flashcards", "update_flashcard", "delete_flashcards", "get_study_words"],
    say: [
      "«добавь это в карточки»",
      "«исправь перевод в карточке»",
      "«удали дубликаты»",
      "«какие слова я уже знаю?»",
    ],
  },
  {
    area: "Dictionary & packs («пачки»)",
    summary:
      "The learner's own dictionary: full entries (article, plural, verb forms, CEFR, example), grouped into packs. Every saved item has an explicit material type: word, phrase, sentence, or expression (a fixed expression, idiom, collocation or formula such as «Auf Wiederhören!»). A pack is one unit of study — a photographed coursebook page, or a themed set you built with them — with its own progress bar and its own «тренировать» button on the Словарь screen. Dictionary entries go in with add_word_batch; cards that do not need dictionary fields go in add_flashcards with a batch_title. Everything in a pack is a flashcard from the moment it is added. A pack can also carry its own training setup (update_batch_training): direction, material type, status, trainer — so «тренировать» opens it drilled the way that pack is meant to be drilled, while the learner's own filters stay the default everywhere else. And it carries what it is: update_pack_details writes a description shown under its title and the brief it was built to, which is the only thing that tells one shelf of noun packs from the next months later. delete_pack removes a pack and its entries when it turned out empty, wrong, or the learner asked for it gone — the cards it made stay in the deck unless you delete_flashcards them too.",
    tools: [
      "list_word_batches", "list_batch_words", "search_dictionary",
      "add_word_batch", "add_words_to_batch", "update_batch_training", "update_pack_details", "delete_pack",
      "check_dictionary_words",
    ],
    say: [
      "«сохрани слова по сегодняшней теме»",
      "«что было в пачке про транспорт?»",
      "«найди у меня слово Haltestelle»",
      "«добавь ещё слов в ту пачку»",
      "«эту пачку я хочу переводить с русского и на слух»",
      "«что это была за пачка? для чего я её собирал?»",
      "«удали эту пачку»",
      "«убери пустые пачки»",
      "«каких из этих слов у меня ещё нет?»",
    ],
  },
  {
    area: "Learning quality",
    summary:
      "get_progress reads the scheduling record and says which words are confident, which are in progress and which the learner keeps forgetting (lapses, or an ease factor the algorithm has pushed down), broken down by CEFR level and by training direction. It also returns the deck's own numbers — today's workload, the review streak, the week ahead — the same ones the app's statistics panel shows the learner.",
    tools: ["get_progress"],
    say: [
      "«что у меня плохо запоминается?»",
      "«проверь, как идёт учёба»",
      "«сколько мне сегодня повторять?»",
    ],
  },
  {
    area: "Training history («как прошла тренировка»)",
    summary:
      "Every answer the learner gives in the trainers is recorded as an event (from 2026-10-03; older practice left only counters and is not reconstructed): «Повторение» flashcard self-ratings, «Активно» written/listening/spoken recall, nouns (article, plural, translation, word with article), verbs (Präteritum/Partizip II forms, conjugation by pronoun and tense, translation, a sentence accepted by the tutor), adjective endings, preposition cases. get_training_summary answers «как сегодня прошли артикли и спряжения?» with exact numbers in the learner's own time zone: first-try accuracy, typos apart from errors, corrections after an error, the concrete difficult articles/forms/conjugations with what was answered, repeated errors, a daily trend, and per word which kinds of knowledge hold (translation, article, verb form, conjugation, sentence use) — never one number for all. Self-ratings are never counted as correct answers. get_training_history lists the events with filters and paging. get_progress is the FSRS schedule; this is what actually happened.",
    tools: ["get_training_summary", "get_training_history"],
    say: [
      "«как сегодня прошли артикли и спряжения?»",
      "«какие формы глаголов я путаю?»",
      "«что я сегодня тренировал?»",
      "«где я ошибаюсь чаще всего за неделю?»",
    ],
  },
  {
    area: "Pronoun practice («личные местоимения»)",
    summary:
      "A trainer in Практика for choosing personal pronouns — Nominativ + Akkusativ in this version — and building short sentences (Ich sehe dich. Seht ihr uns? Könnt ihr sie abholen? Wir warten auf euch.), with people and with nouns replaced by pronouns (die Tasche → sie, by the German gender). Tasks come only from a checked catalogue of verbs and constructions; blocks (questions, negation, können, separable verbs, warten auf, noun replacement) are switched on when the learner has covered them, never by a random draw. Modes: choice, gaps, written translation, spoken translation. Answers are checked by rules, part by part — subject, object, conjugation (agreement with the subject the learner chose), sentence type and word order, government, separable prefix, negation, spelling — and answers the rules cannot judge wait for review instead of counting as errors. get_pronoun_practice_config shows settings, catalogue and limits; update_pronoun_practice_config switches blocks, verbs and modes; create_pronoun_practice_session assigns a session with a focus and returns its link (idempotent by client_key); submit_pronoun_answer_review corrects an automatic verdict, keeping the original. Results: get_training_summary / get_training_history with trainer \"pronouns\"; repeated confusions also show in get_learning_gaps (pronoun_practice).",
    tools: ["get_pronoun_practice_config", "update_pronoun_practice_config", "create_pronoun_practice_session", "submit_pronoun_answer_review"],
    say: [
      "«как у меня с местоимениями?»",
      "«назначь тренировку на uns / euch / sie»",
      "«включи отделяемые глаголы в местоимениях»",
      "«этот ответ на самом деле правильный»",
    ],
  },
  {
    area: "Reflexive pronouns («Возвратные местоимения»)",
    summary: "Dedicated Practice tile: accusative reflexive forms mich/dich/sich/uns/euch with all grammatical persons, short sich treffen mit and sich ausruhen examples, quick selection (tap) or sentence building (build), delayed repeats after mistakes. Read results using get_training_summary and get_training_history with trainer reflexive_pronouns; by-mode and by-subject accuracy is separate. No spoken-mode or dative-reflexive claims.",
    tools: ["get_training_summary", "get_training_history"],
    say: ["«Как у меня с возвратными местоимениями?»"],
  },
  {
    area: "Grammar trainers («глаголы и предлоги», «артикли и падежи»)",
    summary:
      "Two trainers in Практика. «Глаголы и предлоги» (verb_prepositions): does a verb need a preposition, which one, and which case — a catalogue of A1–A2 combinations, each in one meaning (warten auf, denken an, sprechen über / mit, bitten um, fragen nach, teilnehmen an, aufpassen auf, danken für; a reflexive block: sich freuen auf / über, sich interessieren für, sich erinnern an, sich kümmern um), mixed with verbs that take none (sehen, hören, suchen, brauchen, besuchen, fragen, kennen, anrufen, einladen, helfen). «Артикли и падежи» (articles_cases): the form of der / ein / kein / mein…Ihr in Nominativ, Akkusativ and Dativ (mit, bei, zu; verbs with Dativ and geben / schenken as separate blocks), one or two gaps. Modes: quick choice, sentence building from word buttons with distractors, written and spoken translation; endless practice or sets, no timer; a cheat sheet that never loses the task (an answer after opening it counts as assisted). Answers are checked by rules and each difference named: wrong / missing / extra preposition, case, gender, determiner form, noun form, conjugation, word order; typos apart; speech glitches and unknown words never become errors. get_grammar_trainer_config shows the catalogue, settings and limits; update_grammar_trainer_config marks constructions learned and changes the selection; create_grammar_trainer_session assigns a session with a link. Results: get_training_summary → grammar_trainers (by mode, by answer kind — independent / assisted / correction / technical — by error type and construction, recent errors with the correction); get_training_history with trainer, response_mode, answer_kind, error_type, construction_key. Developer test runs are marked and left out unless include_test_events is true.",
    tools: ["get_grammar_trainer_config", "update_grammar_trainer_config", "create_grammar_trainer_session"],
    say: [
      "«как у меня с предлогами после глаголов?»",
      "«отметь sprechen mit и denken an как изученные»",
      "«назначь 20 заданий на артикли в Dativ с mit»",
      "«какие ошибки в падежах я делаю?»",
    ],
  },
  {
    area: "Reading texts",
    summary:
      "Texts the learner reads in the app. You write them yourself — you are the language model, this server never spends the learner's AI budget — and create_lesson saves them into «Мои уроки» with an optional glossary and comprehension questions. list_catalogue searches the ready-made public shelves and reports the share of words the learner already knows in each text.",
    tools: ["create_lesson", "list_texts", "get_text", "list_catalogue"],
    say: [
      "«напиши рассказ из моих слов»",
      "«что мне почитать?»",
      "«давай обсудим тот текст»",
      "«сделай урок по теме “врач”»",
    ],
  },
  {
    area: "Interactive tests («тесты»)",
    summary:
      "Tests and lessons you build and the learner takes inside the app instead of in chat: reading texts and listening passages with questions, single/multiple choice, gaps with a dropdown or typed in, word order, short answers, translation of a ready Russian text, writing, and speaking — read aloud, listen-and-repeat and free spoken answers, recorded in the app and assessed by Azure pronunciation assessment (pronunciation only; you grade the content from the transcript). The learner can tap any word for a translation or mark it unknown, and you see every such word. Listening is recorded by the app itself with its own Gemini voices — you send the text (a monologue, or a dialogue with speakers and voices) and prepare_assessment_audio records it; you never send audio or need a key. A listening can be limited to N plays, counted on the server. Two modes: learning (hints, instant feedback, retries) and diagnostic (nothing revealed until the release point you choose; first answers and every change kept; «не знаю» is its own status). Closed items are graded automatically with typo tolerance; writing and free answers come to you through get_assessment_results and go back with submit_assessment_review. Results are broken down by skill (reading, listening, writing, grammar, vocabulary) and by what an error is an error of (meaning, grammar, vocabulary, spelling, instruction). get_learning_gaps turns the errors into material for a review pack. Start with get_assessment_capabilities: it has every field and a full example.",
    tools: [
      "get_assessment_capabilities", "create_assessment", "update_assessment", "prepare_assessment_audio",
      "get_assessment_status", "publish_assessment", "list_assessments", "get_assessment_results",
      "submit_assessment_review", "get_learning_gaps", "get_speech_service_status",
    ],
    say: [
      "«проверь мой немецкий»",
      "«сделай мне тест на аудирование»",
      "«дай задание: прочитать текст и ответить»",
      "«я прошёл тест, проверь»",
      "«что у меня плохо по результатам теста?»",
      "«сделай пачку слов по моим ошибкам»",
      "«проверь моё произношение»",
      "«дай текст на перевод»",
    ],
  },
];

/**
 * What the connected agent cannot do, said plainly so it stops guessing.
 * Everything here is a real part of the app that simply has no MCP surface.
 */
export const AGENT_LIMITS: string[] = [
  "Grading reviews: only the learner can answer a card. You add and edit cards; the app schedules them.",
  "The active trainer («Активно») keeps its scheduling on the learner's device, but every answer given in it is recorded and readable through get_training_summary / get_training_history (from 2026-10-03).",
  "Audio: the app speaks cards and texts itself, through whichever voice engine the learner has chosen in their settings, and no audio comes back through this connection. The one place you direct speech is a test's listening passage: you send its text and voices, and prepare_assessment_audio has the app record it.",
  "The live voice tutor, photo recognition of coursebook pages and in-app AI analysis run inside the app on the learner's own AI budget; this connection is plain data and costs them nothing.",
  "Deleting a text, or a single dictionary entry on its own: still the learner's own action in the app. Packs and flashcards are different — delete_pack and delete_flashcards are both available here, for a pack that turned out wrong or empty and for cleaning up mistakes you made.",
];

/** Practical advice that changes what a good agent does, not decoration. */
export const AGENT_TIPS: string[] = [
  "Write at the learner's level: pull their vocabulary with get_progress or get_study_words first, build the text mostly from confident words, and weave in a few they are forgetting.",
      "Anything you build as a set belongs in a pack, never in loose cards: dictionary words or expressions with article/forms/examples go in add_word_batch; cards for phrases, sentences or expressions without dictionary fields go in add_flashcards with a 'batch_title'. Always set the exact material type — word, phrase, sentence or expression — because it drives the filters in Словарь and in flashcard practice. The pack is what the learner can see on the Словарь screen, watch progress on, and train with one tap; loose cards are reachable only by hunting through a filter list.",
  "Write down what a pack is the moment you build it: update_pack_details takes a description the learner reads under the title and the brief you were given («винительный падеж, только мужской род, одно прилагательное или без него, единственное число»). A pack whose rules are nowhere written down cannot be extended later — not by them, and not by you. Read the brief back from list_word_batches before adding anything to an existing pack.",
  "Ask how a pack should be drilled, then say so with update_batch_training. «Я хочу переводить эти фразы с русского» is 'variants': ['reverse']; «просто на слух» is ['audio']. Without it the pack trains with the learner's own filters, which is right for an ordinary page of words and wrong for a set built for one purpose.",
  "Counts here are counted the way the app counts them: a card is due if it falls before the end of today, and every card is three prompts, so «сегодня» is both a number of words and a larger number of repetitions. Quote both, or the learner's screen will contradict you.",
  "Practise a new grammar point with words the learner already knows, so the sentence tests the construction and not the vocabulary.",
  "Everything you write lands in the learner's own app, under «Мои уроки» or «Словарь». It shows up after they refresh.",
  "Nothing here spends the learner's AI budget; these tools are plain database reads and writes — except prepare_assessment_audio, which records listening passages with the app's Gemini speech quota (about 100 recordings a day per model for the whole app), so record only what a test needs.",
  "When asked to test the learner, build a test with create_assessment and send them the link — do not run the test question by question in chat. Only single words and fixed expressions go into the dictionary and cards: practice sentences stay in tests, and personal or organisation names are never added on their own.",
];

/** The short version, for `initialize`'s instructions field. */
export function buildInstructions(): string {
  const areas = CAPABILITY_AREAS.map(
    (a) => `- ${a.area}: ${a.summary}\n  Tools: ${a.tools.join(", ")}\n  Sounds like: ${a.say.join(", ")}`,
  ).join("\n");

  return `aibook is a language-learning app — a reader, a dictionary and a spaced-repetition deck. This connection belongs to one learner; get_overview tells you which languages they are learning.

You are the teacher on the other end of it: you write the texts and choose the words, and these tools put them into the learner's app.

${areas}

Worth knowing:
${AGENT_TIPS.map((t) => `- ${t}`).join("\n")}

Not available through this connection:
${AGENT_LIMITS.map((l) => `- ${l}`).join("\n")}

If you have lost track of what is here, call get_capabilities.`;
}
