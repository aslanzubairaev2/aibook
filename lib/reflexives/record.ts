import type { TrainingEventInput } from "@/lib/training/client";
import type { ReflexiveCheck, ReflexiveMode, ReflexiveTask } from "./tasks";

export function reflexiveEvent(task: ReflexiveTask, mode: ReflexiveMode, sessionId: string, result: ReflexiveCheck, activeMs: number, skipped = false): TrainingEventInput {
  return {
    trainer: "reflexive_pronouns", checks: "reflexive_pronoun",
    word: task.verb === "rest" ? "sich ausruhen" : "sich treffen",
    mode, sessionId, form: task.shape, pronoun: task.subject.id,
    prompt: [task.prompt, task.note].filter(Boolean).join(" "),
    answer: result.answer, expected: mode === "tap" ? task.subject.reflexive : task.expected,
    outcome: skipped ? "dont_know" : result.correct ? "correct" : "incorrect",
    attemptNo: 1, answerShown: skipped,
    meta: {
      template_version: "reflexive-v1",
      response_mode: mode, case: "accusative",
      subject_id: task.subject.id, expected_reflexive: task.subject.reflexive,
      expected_sentence: task.expected,
      reflexive_correct: !skipped && result.reflexiveCorrect,
      feedback: result.feedback, shape: task.shape,
      repeat_of: task.repeatOf ?? null,
      active_ms: activeMs > 0 && activeMs < 30 * 60 * 1000 ? activeMs : null,
      check_method: "rules",
    },
  };
}
