import assert from "node:assert/strict";
import test from "node:test";
import { SUBJECTS, REFLEXIVE_FORMS, checkReflexiveBuild, checkReflexiveTap, makeReflexiveTask, reflexiveCycle, reflexiveRepeat } from "./tasks.ts";
import { reflexiveEvent } from "./record.ts";
import { reflexiveSummary } from "./stats.ts";
import { normalizeEvent } from "../training/events.ts";
import type { StoredEvent } from "../training/summary.ts";

test("all nine persons map to the five distinct Akkusativ reflexives", () => {
  assert.deepEqual(SUBJECTS.map((s) => s.reflexive), ["mich", "dich", "sich", "sich", "sich", "uns", "euch", "sich", "sich"]);
  for (const s of SUBJECTS) {
    const task = makeReflexiveTask(s, "rest", "statement");
    for (const f of REFLEXIVE_FORMS) assert.equal(checkReflexiveTap(task, f).correct, f === s.reflexive);
  }
  assert.equal(checkReflexiveTap(makeReflexiveTask(SUBJECTS[0], "rest", "statement"), "mir").correct, false);
});

test("curated verbs are conjugated and separated correctly in all task shapes", () => {
  const ich = SUBJECTS[0], du = SUBJECTS[1], er = SUBJECTS[2], wir = SUBJECTS[5], ihr = SUBJECTS[6], polite = SUBJECTS[8];
  assert.equal(makeReflexiveTask(ich, "rest", "statement").expected, "Ich ruhe mich aus.");
  assert.equal(makeReflexiveTask(du, "meet", "question").expected, "Triffst du dich heute mit Anna?");
  assert.equal(makeReflexiveTask(er, "meet", "time").expected, "Heute trifft er sich mit Anna.");
  assert.equal(makeReflexiveTask(wir, "rest", "time").expected, "Heute ruhen wir uns aus.");
  assert.equal(makeReflexiveTask(ihr, "meet", "statement").expected, "Ihr trefft euch mit Anna.");
  assert.equal(makeReflexiveTask(polite, "rest", "question").expected, "Ruhen Sie sich heute aus?");
  assert.match(makeReflexiveTask(ihr, "rest", "question").note!, /несколько/);
  assert.match(makeReflexiveTask(polite, "rest", "question").note!, /вежливое/);
  assert.match(makeReflexiveTask(SUBJECTS[4], "rest", "statement").note!, /das Kind/);
});

test("every level covers all persons and a bank has exactly one correct token multiset and two distractors", () => {
  for (const level of ["simple", "mixed"] as const) {
    for (let i = 0; i < 30; i++) {
      const tasks = reflexiveCycle(level);
      assert.equal(tasks.length, 9);
      assert.equal(new Set(tasks.map((t) => t.subject.id)).size, 9);
      for (const t of tasks) {
        if (level === "simple") assert.equal(t.shape, "statement");
        if (t.subject.id === "es") assert.equal(t.verb, "rest");
        assert.equal(t.bank.length, t.tokens.length + 2);
        assert.equal(new Set(t.bank).size, t.bank.length);
        for (const word of t.tokens) assert.ok(t.bank.includes(word));
        for (const variant of t.accepted) {
          assert.deepEqual([...variant].sort(), [...t.tokens].sort());
          assert.equal(checkReflexiveBuild(t, variant).correct, true);
        }
      }
    }
  }
});

test("builder accepts alternate modal-free word orders but rejects incorrect reflexive, conjugation and prefix", () => {
  const task = makeReflexiveTask(SUBJECTS[0], "rest", "time");
  assert.equal(checkReflexiveBuild(task, ["ich", "ruhe", "mich", "heute", "aus"]).correct, true);
  assert.equal(checkReflexiveBuild(task, ["ich", "ruhe", "sich", "heute", "aus"]).reflexiveCorrect, false);
  assert.equal(checkReflexiveBuild(task, ["ich", "ruht", "mich", "heute", "aus"]).correct, false);
  assert.equal(checkReflexiveBuild(task, ["ich", "ruhe", "mich", "aus", "heute"]).correct, false);
  assert.equal(checkReflexiveBuild(task, ["ich", "ruhe", "mich", "heute", "aus"]).reflexiveCorrect, true);
});

test("delayed repeat keeps grammatical person, changes verb when possible", () => {
  const task = makeReflexiveTask(SUBJECTS[5], "rest", "statement");
  const repeat = reflexiveRepeat(task);
  assert.equal(repeat.subject.id, task.subject.id);
  assert.notEqual(repeat.verb, task.verb);
  assert.equal(repeat.repeatOf, task.key);
});

test("history recognizes a separate check and trainer, and does not inflate recognition/build or delayed repeats", () => {
  const task = makeReflexiveTask(SUBJECTS[0], "rest", "statement");
  const attempts = [
    reflexiveEvent(task, "tap", "s", checkReflexiveTap(task, "sich"), 100),
    reflexiveEvent(task, "build", "s", checkReflexiveBuild(task, task.tokens), 200),
    reflexiveEvent(reflexiveRepeat(task), "tap", "s", checkReflexiveTap(task, "mich"), 300),
  ];
  const rows = attempts.map((a, i) => normalizeEvent({
    client_event_id: String(i), occurred_at: "2026-12-23T12:00:00Z", local_date: "2026-12-23",
    trainer: a.trainer, checks: a.checks, outcome: a.outcome, mode: a.mode, word: a.word,
    expected: a.expected, answer: a.answer, pronoun: a.pronoun, meta: a.meta, attempt_no: a.attemptNo,
  })) as StoredEvent[];
  assert.ok(rows.every(Boolean));
  const stats = reflexiveSummary(rows);
  assert.equal(stats.correct, 2);
  assert.equal(stats.first_correct, 1);
  assert.equal(stats.by_mode.tap.correct, 1);
  assert.equal(stats.by_mode.build.correct, 1);
  assert.equal(stats.delayed_repeats.correct, 1);
  assert.equal(stats.recent_errors.length, 1);
});
