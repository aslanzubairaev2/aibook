"use client";

import { ChevronRight, Languages, Phone, Layers } from "lucide-react";
import { TestsList } from "@/components/assessment/TestsList";
import { DailyPractice } from "@/components/home/DailyPractice";
import { TodayPlan } from "@/components/home/TodayPlan";
import type { TodayTrainer } from "@/lib/today";
import type { Book, Flashcard, UserProfile } from "@/lib/types";

type Props = {
  cards: Flashcard[];
  books: Book[];
  profile: UserProfile;
  progressRevision?: number;
  onOpenTrainer: (trainer: TodayTrainer) => void;
  onOpenBook: (book: Book) => void;
  onOpenTests: () => void;
  onOpenLiveChat: () => void;
  onOpenLiveTranslate: () => void;
};

export function HomeDashboard({ cards, books, profile, progressRevision, onOpenTrainer, onOpenBook, onOpenTests, onOpenLiveChat, onOpenLiveTranslate }: Props) {
  return (
    <section className="screen home-screen">
      <header className="home-header">
        <h1 className="home-title">AIBook</h1>
        <button
          className="icon-btn livechat-fab"
          onClick={onOpenLiveChat}
          type="button"
          aria-label="Голосовой звонок с AI"
          title="Голосовой звонок с AI"
        >
          <Phone size={19} />
        </button>
      </header>

      {profile.targetLanguage === "de" && profile.nativeLanguage === "ru" && <DailyPractice />}

      <details className="daily-practice-extra" open={profile.targetLanguage !== "de" || profile.nativeLanguage !== "ru"}>
        <summary className="daily-practice-extra-summary today-plan-row">
          <span className="today-plan-icon"><Layers size={18} aria-hidden="true" /></span>
          <span className="today-plan-text"><span className="today-plan-name">Все тренажёры и карточки</span><span className="today-plan-note">Обычная практика и очередь слов</span></span>
          <ChevronRight size={18} className="today-plan-arrow daily-practice-extra-arrow" aria-hidden="true" />
        </summary>
        <TodayPlan
          cards={cards}
          books={books}
          profile={profile}
          revision={progressRevision}
          onOpenTrainer={onOpenTrainer}
          onOpenBook={onOpenBook}
        />
      </details>

      <button className="live-translate-home-card" onClick={onOpenLiveTranslate} type="button">
        <span className="live-translate-home-icon">
          <Languages size={23} />
        </span>
        <span>
          <span className="action-card-label">Для реального разговора</span>
          <strong className="action-card-title">Live перевод</strong>
          <span className="action-card-sub">Слушайте русский перевод почти без задержки</span>
        </span>
        <ChevronRight size={20} className="action-card-arrow" />
      </button>

      <TestsList onOpenAll={onOpenTests} />
    </section>
  );
}
