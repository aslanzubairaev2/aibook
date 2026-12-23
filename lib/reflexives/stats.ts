import type { StoredEvent } from "@/lib/training/summary";

/** Recognition and sentence building are distinct evidence, not spoken mastery. */
export function reflexiveSummary(rows: StoredEvent[]) {
  const counts = (events: StoredEvent[]) => {
    const judged = events.filter((e) => ["correct", "incorrect", "dont_know"].includes(e.outcome));
    const first = judged.filter((e) => e.attempt_no === 1 && !e.hint_used && !e.meta.repeat_of);
    return {
      answered: judged.length,
      correct: judged.filter((e) => e.outcome === "correct").length,
      reflexive_correct: judged.filter((e) => e.meta.reflexive_correct === true).length,
      first_answers: first.length,
      first_correct: first.filter((e) => e.outcome === "correct").length,
    };
  };
  return {
    ...counts(rows),
    by_mode: Object.fromEntries(["tap", "build"].map((mode) => [mode, counts(rows.filter((e) => e.mode === mode))])),
    by_subject: Object.fromEntries([...new Set(rows.map((e) => e.pronoun).filter((p): p is string => !!p))].map((person) => [person, counts(rows.filter((e) => e.pronoun === person))])),
    delayed_repeats: counts(rows.filter((e) => !!e.meta.repeat_of)),
    recent_errors: rows.filter((e) => e.outcome === "incorrect" || e.outcome === "dont_know").sort((a, b) => b.occurred_at.localeCompare(a.occurred_at)).slice(0, 20).map((e) => ({
      at: e.occurred_at, mode: e.mode, prompt: e.prompt, answer: e.answer, expected: e.expected,
      expected_sentence: e.meta.expected_sentence, reflexive_correct: e.meta.reflexive_correct, feedback: e.meta.feedback,
    })),
  };
}
