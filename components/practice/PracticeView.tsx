"use client";

import { useMemo, useState } from "react";
import { BookA, ChevronRight, Flame, Link2, Repeat, Shapes, Signpost, Users } from "lucide-react";
import { computeDeckStats, heldBackNewCards, normalizeNewPerDay } from "@/lib/cards";
import { getCardVariantProgressMap, getLocalNounsDict, getLocalOtherPosDict, getLocalVerbsDict } from "@/lib/db/local";
import { isNounEntry, nounGender } from "@/lib/nounForms";
import { isPrepositionEntry, prepositionCaseFor } from "@/lib/prepositionForms";
import { isAdjectiveEntry } from "@/lib/adjectiveEndings";
import { normalizePos } from "@/lib/verbForms";
import type { Flashcard, UserProfile } from "@/lib/types";

type Props = {
  cards: Flashcard[];
  profile: UserProfile;
  onOpenCards: () => void;
  onOpenVerbs: () => void;
  onOpenNouns: () => void;
  onOpenOtherPos: () => void;
  onOpenPronouns: () => void;
  onOpenReflexives: () => void;
  onOpenVerbPreps: () => void;
  onOpenArticles: () => void;
};

/**
 * The one place the app trains anything.
 *
 * Карточки, Глаголы and Существительные used to be three unrelated entries
 * competing for room in a five-slot tab bar; they are three drills over the
 * same dictionary, so they belong behind one door. Each row says how much
 * material it currently has, read from the caches the screens themselves keep
 * — so the numbers are there instantly and cost no network call.
 */
export function PracticeView({ cards, profile, onOpenCards, onOpenVerbs, onOpenNouns, onOpenOtherPos, onOpenPronouns, onOpenReflexives, onOpenVerbPreps, onOpenArticles }: Props) {
  // The card module's own boundary for "due today", so this tile and the
  // trainer can never disagree about the number.
  const todayEndTime = useMemo(() => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    return end.getTime();
  }, []);

  // Repetitions lead, as in the trainer's own headline: a card is three
  // prompts (recognition, recall, listening), and "390" here against "680"
  // there was the same queue counted in two units.
  const due = useMemo(() => {
    const now = new Date(todayEndTime);
    const held = heldBackNewCards(cards, normalizeNewPerDay(profile.cardFilters?.newPerDay), now);
    const stats = computeDeckStats(cards, getCardVariantProgressMap(), now, held);
    return { reps: stats.dueReps, cards: stats.dueCards };
  }, [cards, todayEndTime, profile.cardFilters?.newPerDay]);

  // Read once at mount: the counts are a hint about how much there is to do,
  // not a live figure worth a request every time this screen is opened.
  const counts = useState(() => {
    const verbs = getLocalVerbsDict(profile.targetLanguage)?.entries ?? [];
    const nouns = getLocalNounsDict(profile.targetLanguage)?.entries ?? [];
    const otherPos = getLocalOtherPosDict(profile.targetLanguage)?.entries ?? [];
    return {
      verbs: verbs.filter((e) => normalizePos(e.part_of_speech).includes("глагол")).length,
      nouns: nouns.filter((e) => isNounEntry(e) && nounGender(e) !== null).length,
      otherPos: otherPos.filter((e) => (isPrepositionEntry(e) && prepositionCaseFor(e) !== null) || isAdjectiveEntry(e)).length,
    };
  })[0];

  return (
    <section className="screen practice-view">
      <header className="screen-header">
        <div>
          <p className="eyebrow">Практика</p>
          <h1>Что тренируем</h1>
        </div>
      </header>

      <div className="practice-list">
        <button className="action-card study glass-card" onClick={onOpenCards} type="button">
          <span className="action-card-icon">
            <Flame size={24} fill={due.reps > 0 ? "var(--green)" : "none"} style={{ color: due.reps > 0 ? "var(--green)" : "var(--text-muted)" }} />
          </span>
          <span>
            <span className="action-card-label">Карточки</span>
            <strong className="action-card-title">
              {due.reps > 0 ? `Повторить сегодня: ${due.reps}` : "Изучение слов и фраз"}
            </strong>
            <span className="action-card-sub">
              {due.reps > 0 ? `${due.cards} карточек · интервальное повторение` : "Слова, фразы и предложения — интервальное повторение"}
            </span>
          </span>
          <ChevronRight size={20} className="action-card-arrow" />
        </button>

        <button className="action-card reading glass-card" onClick={onOpenVerbs} type="button">
          <span className="action-card-icon"><Repeat size={24} /></span>
          <span>
            <span className="action-card-label">Глаголы и времена</span>
            <strong className="action-card-title">Формы и спряжения</strong>
            <span className="action-card-sub">
              {counts.verbs > 0 ? `${counts.verbs} глаголов из словаря` : "Infinitiv · Präteritum · Partizip II"}
            </span>
          </span>
          <ChevronRight size={20} className="action-card-arrow" />
        </button>

        <button className="action-card nouns glass-card" onClick={onOpenNouns} type="button">
          <span className="action-card-icon"><BookA size={24} /></span>
          <span>
            <span className="action-card-label">Артикли и существительные</span>
            <strong className="action-card-title">Род и артикли</strong>
            <span className="action-card-sub">
              {counts.nouns > 0 ? `${counts.nouns} существительных из словаря` : "der · die · das и множественное число"}
            </span>
          </span>
          <ChevronRight size={20} className="action-card-arrow" />
        </button>

        <button className="action-card otherpos glass-card" onClick={onOpenOtherPos} type="button">
          <span className="action-card-icon"><Link2 size={24} /></span>
          <span>
            <span className="action-card-label">Другие части речи</span>
            <strong className="action-card-title">Предлоги и прилагательные</strong>
            <span className="action-card-sub">
              {counts.otherPos > 0 ? `${counts.otherPos} слов из словаря` : "Падеж предлога · окончания прилагательных"}
            </span>
          </span>
          <ChevronRight size={20} className="action-card-arrow" />
        </button>

        <button className="action-card pronouns glass-card" onClick={onOpenPronouns} type="button">
          <span className="action-card-icon"><Users size={24} /></span>
          <span>
            <span className="action-card-label">Личные местоимения</span>
            <strong className="action-card-title">Кто кого: ich · mich · uns · euch</strong>
            <span className="action-card-sub">Nominativ и Akkusativ · письмо, голос, выбор</span>
          </span>
          <ChevronRight size={20} className="action-card-arrow" />
        </button>

        <button className="action-card pronouns glass-card" onClick={onOpenReflexives} type="button">
          <span className="action-card-icon"><Repeat size={24} /></span>
          <span>
            <span className="action-card-label">Возвратные местоимения</span>
            <strong className="action-card-title">mich · dich · sich · uns · euch</strong>
            <span className="action-card-sub">Akkusativ · быстрый выбор и сборка предложения</span>
          </span>
          <ChevronRight size={20} className="action-card-arrow" />
        </button>
        <button className="action-card pronouns glass-card" onClick={onOpenVerbPreps} type="button">
          <span className="action-card-icon"><Signpost size={24} /></span>
          <span>
            <span className="action-card-label">Глаголы и предлоги</span>
            <strong className="action-card-title">warten auf · sprechen mit · hören без предлога</strong>
            <span className="action-card-sub">Нужен ли предлог, какой и какой падеж · сборка, выбор, письмо, голос</span>
          </span>
          <ChevronRight size={20} className="action-card-arrow" />
        </button>

        <button className="action-card nouns glass-card" onClick={onOpenArticles} type="button">
          <span className="action-card-icon"><Shapes size={24} /></span>
          <span>
            <span className="action-card-label">Артикли и падежи</span>
            <strong className="action-card-title">einen Drucker · mit dem Bus · meine Eltern</strong>
            <span className="action-card-sub">der · ein · kein · mein в Nominativ, Akkusativ, Dativ</span>
          </span>
          <ChevronRight size={20} className="action-card-arrow" />
        </button>
      </div>
    </section>
  );
}
