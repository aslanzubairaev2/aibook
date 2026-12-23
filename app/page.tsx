"use client";

import { startTransition, useCallback, useEffect, useRef, useState } from "react";
import { franc } from "franc-min";
import { QuickWordPreview } from "@/components/word-modal/QuickWordPreview";
import { WordContextMenu } from "@/components/word-menu/WordContextMenu";
import { FLASHCARD_PREVIEW_EVENT } from "@/lib/wordMenu";
import { AppShell } from "@/components/ui/AppShell";
import { AudioScrubber } from "@/components/ui/AudioScrubber";
import { HomeDashboard } from "@/components/home/HomeDashboard";
import {
  AuthScreen, CardsView, DictionaryView, DiscoverView, GrammarView, HomeworkView, LibraryView, LiveChatModal,
  LiveTranslateView, NounsView, OtherPosView, PracticeView, PronounsView, ReaderView, ReflexiveView, SettingsView, VerbsView,
  preloadScreens,
} from "@/components/ui/lazyScreens";
import { AuthProvider, useAuth } from "@/lib/auth/useAuth";
import {
  sbGetBooks, sbGetChapters, sbGetFlashcards, sbGetSettings, sbGetProgress,
  sbGetCardVariantProgress, sbUpsertCardVariantProgress,
  sbUpsertBook, sbUpsertChapter, sbUpsertLastView, sbAuthHeaders, supabase,
  type DbBook, type DbCardVariantProgress, type DbReadingProgress, type DbUserSettings, type DbFlashcard,
} from "@/lib/db/supabase";
import { getLocalBooks, getLocalCards, hydrateLocalCards, getLocalLastView, getLocalProfile, saveLocalBook, saveLocalCard, deleteLocalCard, deleteLocalCards, saveLocalLastView, saveLocalProfile, saveLocalBooks, saveLocalCards, saveLocalReaderSelection, saveLocalProgressAnchor, setLocalNamespace, getLocalNamespace, getCardVariantProgressMap, saveCardVariantProgressMap } from "@/lib/db/local";
import { freshFetch } from "@/lib/net/freshFetch";
import { flushTrainingEvents } from "@/lib/training/client";
import { flushCardOutbox, overlayPendingCards, pushCard, pushCardDeletes } from "@/lib/sync/cardOutbox";
import { pullProgress, startProgressSync, stopProgressSync } from "@/lib/sync/progressSync";
import { parseBook } from "@/lib/parser/index";
import { ALL_TRAIN_VARIANTS, mergeCardVariantProgress, type TrainBatch } from "@/lib/cards";
import { normalizeTtsProvider } from "@/lib/ttsProviders";
import { normalizeLiveTranslateProvider } from "@/lib/ai/liveTranslateState";
import type { AppSection, Book, CardVariantState, Flashcard, ReaderProgressSnapshot, UserProfile } from "@/lib/types";
import type { HomeworkBook } from "@/components/homework/HomeworkView";
import type { HomeworkAnswers } from "@/components/homework/homeworkAnswers";
import { assignHomeworkAnswerKeys, parseExercise, type HomeworkExercise } from "@/lib/ai/buildHomeworkPrompt";

// ─── Inner app (needs auth context) ─────────────────────────────────────────

type CatalogBook = {
  id: number;
  title: string;
  authors: { name: string }[];
  languages: string[];
  formats: Record<string, string>;
};

type DownloadTask = {
  bookId: number;
  title: string;
  progress: number;
  status: "downloading" | "parsing" | "saving" | "done" | "error";
  message: string;
  bookLocalId?: string;
};

const COVER_COLORS = [
  "linear-gradient(160deg, #c49a28 0%, #7a5c10 100%)",
  "linear-gradient(160deg, #4a7a5c 0%, #254030 100%)",
  "linear-gradient(160deg, #3a5c8a 0%, #1a2c4a 100%)",
  "linear-gradient(160deg, #8a3a3a 0%, #4a1a1a 100%)",
  "linear-gradient(160deg, #6a3a8a 0%, #35174a 100%)",
  "linear-gradient(160deg, #8a5a2a 0%, #4a2a0a 100%)",
];

const DOWNLOAD_START_MESSAGE = "\u041d\u0430\u0447\u0438\u043d\u0430\u0435\u043c \u0437\u0430\u0433\u0440\u0443\u0437\u043a\u0443";
const BOOK_TEXT_UNAVAILABLE_ERROR = "\u0422\u0435\u043a\u0441\u0442 \u043a\u043d\u0438\u0433\u0438 \u043d\u0435\u0434\u043e\u0441\u0442\u0443\u043f\u0435\u043d";
const BOOK_TEXT_DOWNLOAD_ERROR = "\u041d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0441\u043a\u0430\u0447\u0430\u0442\u044c \u0442\u0435\u043a\u0441\u0442 \u043a\u043d\u0438\u0433\u0438";
const DOWNLOADED_MESSAGE = "\u0417\u0430\u0433\u0440\u0443\u0436\u0435\u043d\u043e";
const DOWNLOADING_TEXT_MESSAGE = "\u0417\u0430\u0433\u0440\u0443\u0436\u0430\u0435\u043c \u0442\u0435\u043a\u0441\u0442";
const PARSING_TEXT_MESSAGE = "\u0420\u0430\u0437\u0431\u0438\u0440\u0430\u0435\u043c \u0442\u0435\u043a\u0441\u0442";
const EMPTY_BOOK_ERROR = "\u0424\u0430\u0439\u043b \u043f\u0443\u0441\u0442\u043e\u0439 \u0438\u043b\u0438 \u043d\u0435 \u0443\u0434\u0430\u043b\u043e\u0441\u044c \u0440\u0430\u0437\u043e\u0431\u0440\u0430\u0442\u044c \u0442\u0435\u043a\u0441\u0442";
const UNKNOWN_AUTHOR = "\u041d\u0435\u0438\u0437\u0432\u0435\u0441\u0442\u0435\u043d";
const START_CHAPTER = "\u041d\u0430\u0447\u0430\u043b\u043e";
const SAVING_TO_LIBRARY_MESSAGE = "\u0421\u043e\u0445\u0440\u0430\u043d\u044f\u0435\u043c \u0432 \u0431\u0438\u0431\u043b\u0438\u043e\u0442\u0435\u043a\u0443";
const BOOK_IN_LIBRARY_MESSAGE = "\u041a\u043d\u0438\u0433\u0430 \u0432 \u0431\u0438\u0431\u043b\u0438\u043e\u0442\u0435\u043a\u0435";
const DOWNLOAD_ERROR_MESSAGE = "\u041e\u0448\u0438\u0431\u043a\u0430 \u0437\u0430\u0433\u0440\u0443\u0437\u043a\u0438";
const DEFAULT_CHAPTER_TITLE = "\u0413\u043b\u0430\u0432\u0430 1";
const APP_SECTIONS: AppSection[] = ["home", "discover", "dictionary", "practice", "books", "reader", "homework", "cards", "verbs", "nouns", "otherpos", "pronouns", "reflexives", "verbpreps", "articles", "settings", "auth", "live-translate"];

function pickColor(title: string) {
  let hash = 0;
  for (const ch of title) hash = (hash * 31 + ch.charCodeAt(0)) & 0xffff;
  return COVER_COLORS[hash % COVER_COLORS.length];
}

function isAppSection(value: string | null | undefined): value is AppSection {
  return Boolean(value && APP_SECTIONS.includes(value as AppSection));
}

function getLatestProgress(progress: DbReadingProgress[]): DbReadingProgress | null {
  return [...progress].sort((a, b) => {
    return new Date(b.last_read_at).getTime() - new Date(a.last_read_at).getTime();
  })[0] ?? null;
}

function dbProgressToSnapshot(progress: DbReadingProgress): ReaderProgressSnapshot {
  return {
    bookId: progress.book_id,
    paragraphIndex: progress.paragraph_index,
    charOffset: progress.char_offset ?? 0,
    percentage: Number(progress.percentage ?? 0),
    lastReadAt: progress.last_read_at,
    selectionState: progress.selection_state ?? null,
  };
}

type SharedBookMeta = {
  id: string;
  title: string;
  author: string | null;
  language: string;
  cefr_level: string | null;
  source_type: string;
  course_id: string | null;
  course_title: string | null;
  lesson_order: number | null;
  cover_url: string | null;
  metadata: Record<string, unknown>;
};

type LessonProgressInfo = {
  paragraph_index: number;
  char_offset: number;
  percentage: number;
  last_read_at: string | null;
};

async function fetchLessonProgress(): Promise<Record<string, LessonProgressInfo>> {
  try {
    const res = await freshFetch("/api/lesson-progress", { headers: await sbAuthHeaders() });
    if (!res.ok) return {};
    const data = await res.json() as { progress?: Array<{ shared_book_id: string; paragraph_index: number; char_offset?: number; percentage: number; last_read_at?: string | null }> };
    const map: Record<string, LessonProgressInfo> = {};
    for (const p of data.progress ?? []) {
      map[p.shared_book_id] = {
        paragraph_index: p.paragraph_index ?? 0,
        char_offset: p.char_offset ?? 0,
        percentage: Number(p.percentage ?? 0),
        last_read_at: p.last_read_at ?? null,
      };
    }
    return map;
  } catch {
    return {};
  }
}

function lessonProgressToSnapshot(sharedBookId: string, lp: LessonProgressInfo): ReaderProgressSnapshot {
  return {
    bookId: sharedBookId,
    paragraphIndex: lp.paragraph_index,
    charOffset: lp.char_offset,
    percentage: lp.percentage,
    lastReadAt: lp.last_read_at ?? "",
    selectionState: null,
  };
}

function getLatestLessonProgress(
  lessonProgress: Record<string, LessonProgressInfo>,
): { sharedBookId: string; info: LessonProgressInfo } | null {
  let best: { sharedBookId: string; info: LessonProgressInfo } | null = null;
  for (const [sharedBookId, info] of Object.entries(lessonProgress)) {
    if (!info.last_read_at) continue;
    if (!best || new Date(info.last_read_at).getTime() > new Date(best.info.last_read_at!).getTime()) {
      best = { sharedBookId, info };
    }
  }
  return best;
}

/** Rebuild a shared lesson (Klexikon / CEFR / generated) into a Book so reading can resume on app load. */
async function loadLessonBook(sharedBookId: string, paragraphIndex: number, percentage: number): Promise<Book | null> {
  try {
    // AI-generated lessons are owner-scoped, so the token has to travel with
    // every one of these calls or they come back empty.
    const headers = await sbAuthHeaders();
    const [metaRes, chRes] = await Promise.all([
      freshFetch(`/api/shared-books?id=${sharedBookId}`, { headers }),
      freshFetch(`/api/shared-books/${sharedBookId}/chapters`, { headers }),
    ]);
    const metaData = await metaRes.json() as { books?: SharedBookMeta[] };
    const meta = metaData.books?.[0];
    if (!meta) return null;

    const chData = await chRes.json() as { paragraphs?: string[] };
    const paragraphs = chData.paragraphs ?? [];
    if (paragraphs.length === 0) return null;

    let courseBooks: SharedBookMeta[] = [meta];
    if (meta.course_id) {
      const courseRes = await freshFetch(`/api/shared-books?course_id=${meta.course_id}`, { headers });
      const courseData = await courseRes.json() as { books?: SharedBookMeta[] };
      if (courseData.books && courseData.books.length > 0) courseBooks = courseData.books;
    }
    const courseIdx = courseBooks.findIndex((b) => b.id === sharedBookId);
    const prevBook = courseIdx > 0 ? courseBooks[courseIdx - 1] : undefined;
    const nextBook = courseIdx >= 0 && courseIdx < courseBooks.length - 1 ? courseBooks[courseIdx + 1] : undefined;

    return {
      id: sharedBookId,
      title: meta.title,
      author: meta.author ?? "Учебный материал",
      language: meta.language,
      format: "txt",
      progress: percentage,
      paragraphIndex,
      chapterTitle: meta.title,
      lastReadAt: new Date().toLocaleDateString("ru"),
      coverColor: (meta.metadata?.cover_color as string) ?? "#3a5c8a",
      coverUrl: meta.cover_url,
      paragraphs,
      cefrLevel: (meta.cefr_level as Book["cefrLevel"]) ?? null,
      sourceType: meta.source_type as Book["sourceType"],
      sharedBookId,
      lessonContext: {
        courseId: meta.course_id ?? "standalone",
        courseTitle: meta.course_title ?? "Учебные материалы",
        sharedBookId,
        lessonOrder: meta.lesson_order ?? (courseIdx >= 0 ? courseIdx : 0),
        totalLessons: courseBooks.length,
        prevLesson: prevBook ? { sharedBookId: prevBook.id, title: prevBook.title } : undefined,
        nextLesson: nextBook ? { sharedBookId: nextBook.id, title: nextBook.title } : undefined,
      },
    };
  } catch (err) {
    console.error("loadLessonBook:", err);
    return null;
  }
}

function AppInner() {
  const { user, isLoading: authLoading } = useAuth();
  const [section, setSection] = useState<AppSection>("home");
  // A pack handed over from Словарь to be written up as a text or a lesson.
  // The composer lives in Каталог, so the pack travels with the navigation.
  const [discoverPack, setDiscoverPack] = useState<{ title: string; brief: string; words: string[] } | null>(null);
  // Set when arriving from "train this batch" so the card module opens on the
  // right tab with the batch filter already applied.
  const [cardsInitialTab, setCardsInitialTab] = useState<"all" | "train" | null>(null);
  // The dictionary batch being trained right now, if any. Session-only.
  const [trainBatch, setTrainBatch] = useState<TrainBatch | null>(null);
  // «Перейти к флешкарте» from anywhere: the card opens in the trainer, and
  // «назад» returns to the screen it was asked from.
  const [previewCard, setPreviewCard] = useState<{ id: string; from: AppSection } | null>(null);
  const sectionRef = useRef(section);
  useEffect(() => { sectionRef.current = section; }, [section]);
  useEffect(() => {
    const open = (e: Event) => {
      const id = (e as CustomEvent<string>).detail;
      const from = sectionRef.current;
      setPreviewCard((prev) => ({ id, from: from === "cards" && prev ? prev.from : from }));
      setSection("cards");
    };
    window.addEventListener(FLASHCARD_PREVIEW_EVENT, open);
    return () => window.removeEventListener(FLASHCARD_PREVIEW_EVENT, open);
  }, []);
  // Which book is having its text fetched, so the shelf can show a spinner.
  const [openingBookId, setOpeningBookId] = useState<string | null>(null);
  const [isLiveChatOpen, setIsLiveChatOpen] = useState(false);
  const [liveChatTextContext, setLiveChatTextContext] = useState<{ text: string } | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [cards, setCards] = useState<Flashcard[]>([]);
  const [profile, setProfile] = useState<UserProfile>({
    nativeLanguage: "ru",
    targetLanguage: "de",
    uiLanguage: "ru",
    readingMinutes: 0,
    booksStarted: 0,
    booksFinished: 0,
    savedItems: 0,
  });
  const [activeBook, setActiveBook] = useState<Book | null>(null);
  const [activeHomework, setActiveHomework] = useState<{ book: HomeworkBook; exercises: HomeworkExercise[]; initialAnswers: HomeworkAnswers } | null>(null);
  const [readerOrigin, setReaderOrigin] = useState<AppSection>("home");
  const [discoverInitialTab, setDiscoverInitialTab] = useState<"classic" | "audio" | "klexikon" | "cefr" | "videos" | "lessons" | "tests">("classic");
  const [discoverVideoQuery, setDiscoverVideoQuery] = useState<string | null>(null);
  const [discoverVideoLang, setDiscoverVideoLang] = useState<string | null>(null);
  const [isHydrated, setIsHydrated] = useState(false);
  const [isRemoteSyncReady, setIsRemoteSyncReady] = useState(false);
  const [readerProgressByBook, setReaderProgressByBook] = useState<Record<string, ReaderProgressSnapshot>>({});
  const [downloadTasks, setDownloadTasks] = useState<Record<number, DownloadTask>>({});
  // Identity we've already loaded data for ("user:<id>" | "guest"). Guards against
  // re-running loadData on every onAuthStateChange (token refresh, tab focus / app
  // resume), which would re-apply the synced last view and yank the reader back.
  const loadedIdentityRef = useRef<string | null>(null);
  // Bumped when the per-direction schedules were re-read from the account, so
  // screens that hold a snapshot of them know to take a new one.
  const [progressRevision, setProgressRevision] = useState(0);

  // A screen can disappear while an async open/load operation is finishing
  // (or after a lesson/book was deleted). Do this redirect in an effect rather
  // than calling setState from JSX; the latter can turn a simple Back action
  // into a render loop and the browser's generic "page couldn't load" screen.
  useEffect(() => {
    const target = section === "reader" && !activeBook && books.length === 0
      ? "books"
      : section === "homework" && !activeHomework
        ? "discover"
        : null;
    if (!target) return;
    const timer = window.setTimeout(() => {
      if (target === "discover") setDiscoverInitialTab("lessons");
      setSection(target);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [activeBook, activeHomework, books.length, section]);

  useEffect(() => {
    if (!isHydrated) return;
    // A reflexive drill is ephemeral; restore its parent, without a new DB last_section value.
    const savedSection = section === "reflexives" ? "practice" : section;
    saveLocalLastView(savedSection, activeBook?.id ?? null);
    if (user && isRemoteSyncReady) {
      void sbUpsertLastView(user.id, savedSection, activeBook?.id ?? null);
    }
  }, [section, activeBook?.id, isHydrated, isRemoteSyncReady, user]);

  // ─── Data loading ─────────────────────────────────────────────────────────
  function applySyncedLastView(
    settings: DbUserSettings | null,
    progress: DbReadingProgress[],
    availableBooks: Book[],
    lessonProgress: Record<string, LessonProgressInfo> = {},
  ) {
    // Last-write-wins between this device and the account, by timestamp.
    //
    // The account's row is not automatically the truth: every section change
    // is saved locally at once but only reaches Supabase once this very load
    // has finished (isRemoteSyncReady), so the server's copy is routinely
    // BEHIND what this device did last. Letting it win unconditionally is
    // what yanked the learner back to an old screen — usually "home" — after
    // a reload, a tab switch, or the phone waking the page back up.
    //
    // A device with no local view (a fresh install, a new phone) has
    // localTime = 0, so the account's view still restores there, which is the
    // case cross-device sync actually exists for.
    const localView = getLocalLastView();
    const localTime = localView?.updatedAt ? Date.parse(localView.updatedAt) : 0;
    const remoteTime = settings?.last_view_updated_at ? Date.parse(settings.last_view_updated_at) : 0;
    if (localTime > 0 && localTime >= remoteTime) return;

    const latestProgress = getLatestProgress(progress);
    const latestLesson = getLatestLessonProgress(lessonProgress);
    const remoteSection = isAppSection(settings?.last_section) ? settings.last_section : null;
    const remoteBookId = settings?.last_book_id ?? latestProgress?.book_id ?? null;

    const openOwnBook = (book: Book) => {
      setActiveBook(book);
      setSection("reader");
      saveLocalLastView("reader", book.id);
    };

    const openLesson = (sharedBookId: string, lp: LessonProgressInfo) => {
      void loadLessonBook(sharedBookId, lp.paragraph_index, lp.percentage).then((lessonBook) => {
        if (lessonBook) {
          setActiveBook(lessonBook);
          setSection("reader");
          saveLocalLastView("reader", lessonBook.id);
        } else {
          setSection("books");
          saveLocalLastView("books", null);
        }
      });
    };

    // Whatever was read most recently across own books and shared lessons.
    const ownTime = latestProgress ? new Date(latestProgress.last_read_at).getTime() : -1;
    const lessonTime = latestLesson?.info.last_read_at ? new Date(latestLesson.info.last_read_at).getTime() : -1;
    const openMostRecentlyRead = (): boolean => {
      if (lessonTime > ownTime && latestLesson) {
        openLesson(latestLesson.sharedBookId, latestLesson.info);
        return true;
      }
      const book = availableBooks.find((item) => item.id === latestProgress?.book_id);
      if (book) {
        openOwnBook(book);
        return true;
      }
      return false;
    };

    if (remoteSection === "reader") {
      // The exact book that was open on the other device: an own book…
      const book = availableBooks.find((item) => item.id === remoteBookId);
      if (book) {
        openOwnBook(book);
        return;
      }

      // …or a shared lesson (Klexikon / CEFR / generated), whose progress lives in
      // user_lesson_progress. Rebuild it and resume. This must be checked
      // before any "latest own book" fallback, otherwise reading a lesson
      // last would reopen an older own book on the next device.
      if (remoteBookId && lessonProgress[remoteBookId]) {
        openLesson(remoteBookId, lessonProgress[remoteBookId]);
        return;
      }

      // Stale last_book_id → resume whatever has the freshest progress.
      if (openMostRecentlyRead()) return;

      setSection("books");
      saveLocalLastView("books", null);
      return;
    }

    if (remoteSection) {
      const book = remoteBookId ? availableBooks.find((item) => item.id === remoteBookId) : null;
      if (book) setActiveBook(book);
      setSection(remoteSection);
      saveLocalLastView(remoteSection, book?.id ?? null);
      return;
    }

    openMostRecentlyRead();
  }

  const loadData = useCallback(async (userId: string) => {
    setIsRemoteSyncReady(false);
    
    // Set dynamic namespace for the specific user before loading from cache
    setLocalNamespace(`user:${userId}`);
    startProgressSync(userId);
    
    // The saved screen is restored before anything is awaited: it needs no
    // books to be known, and waiting on IndexedDB first is what made a wake-up
    // or a reload show "home" for a moment before snapping back.
    const lastView = getLocalLastView();
    if (lastView?.section && lastView.section !== "reader" && isAppSection(lastView.section)) {
      setSection(lastView.section);
    }

    // Load from cache immediately for instant UI
    const [localBooks, storedCards] = await Promise.all([getLocalBooks(), hydrateLocalCards()]);
    // Shared lessons are cached alongside own books for instant resume,
    // but they don't belong in the library list.
    setBooks(localBooks.filter((b) => !b.sharedBookId));
    setCards(overlayPendingCards(storedCards));
    setProfile(getLocalProfile());
    
    if (lastView?.section === "reader" && lastView.bookId) {
      const lastBook = localBooks.find((book) => book.id === lastView.bookId);
      if (lastBook) {
        setActiveBook(lastBook);
        setSection("reader");
      } else {
        setActiveBook(null);
        setSection("books");
      }
    } else if (lastView?.section && ["home", "discover", "books", "cards", "verbs", "settings"].includes(lastView.section)) {
      const lastBook = lastView.bookId ? localBooks.find((b) => b.id === lastView.bookId) : null;
      setActiveBook(lastBook ?? null);
      setSection(lastView.section as AppSection);
    } else {
      setActiveBook(null);
      setSection("home");
    }
    setIsHydrated(true);

    // Then fetch fresh data from Supabase in background
    const [dbBooks, dbCards, dbSettings, dbProgress, lessonProgress, dbVariantProgress] = await Promise.all([
      sbGetBooks(userId),
      sbGetFlashcards(userId),
      sbGetSettings(userId),
      sbGetProgress(userId),
      fetchLessonProgress(),
      sbGetCardVariantProgress(userId),
    ]);

    // Supabase is the cross-device source of truth, while the local mirror
    // keeps reviews working offline. This also uploads progress created before
    // server-side variant storage existed.
    const remoteVariantProgress = variantRowsToState(dbVariantProgress ?? []);
    const mergedVariantProgress = mergeCardVariantProgress(getCardVariantProgressMap(), remoteVariantProgress);
    saveCardVariantProgressMap(mergedVariantProgress);
    const remoteCardIds = new Set(dbCards.map((card) => card.id));
    const variantWrites = Object.entries(mergedVariantProgress).flatMap(([cardId, state]) =>
      (["reverse", "audio"] as const)
        .filter((variant) => state[variant] && remoteCardIds.has(cardId))
        .map((variant) => ({ cardId, variant, progress: state[variant]! })),
    );
    if (variantWrites.length > 0) await sbUpsertCardVariantProgress(userId, variantWrites);
    // Lesson (shared book) snapshots restore the exact sentence via char_offset;
    // own-book snapshots win on a (theoretically impossible) id collision.
    setReaderProgressByBook({
      ...Object.fromEntries(Object.entries(lessonProgress).map(([sharedBookId, lp]) => [
        sharedBookId,
        lessonProgressToSnapshot(sharedBookId, lp),
      ])),
      ...Object.fromEntries(dbProgress.map((progress) => [
        progress.book_id,
        dbProgressToSnapshot(progress),
      ])),
    });

    // Build Book objects from Supabase data
    if (dbBooks.length > 0) {
      const progressMap = new Map(dbProgress.map((p) => [p.book_id, p]));
      dbProgress.forEach((progress) => {
        saveLocalProgressAnchor(progress.book_id, progress.paragraph_index, progress.char_offset ?? 0);
        if (progress.selection_state) saveLocalReaderSelection(progress.book_id, progress.selection_state);
      });
      // Metadata only. Pulling every chapter of every book on start-up meant
      // a library of real books arrived as tens of megabytes of text — held in
      // state, written to IndexedDB, and parsed again on the next launch. The
      // text of a book is fetched when that book is opened (openBookById), and
      // a locally cached copy is reused when there is one.
      const cachedById = new Map(localBooks.map((b) => [b.id, b]));
      const shelfBooks: Book[] = dbBooks.map((db) => {
        const prog = progressMap.get(db.id);
        const cached = cachedById.get(db.id);
        return dbBookToBook(db, cached?.paragraphs ?? [], prog?.paragraph_index ?? 0, prog?.percentage ?? 0);
      });
      setBooks(shelfBooks);
      // Keep cached shared lessons so "continue reading" works instantly and offline.
      await saveLocalBooks([...shelfBooks, ...localBooks.filter((b) => b.sharedBookId)]);
      applySyncedLastView(dbSettings, dbProgress, shelfBooks, lessonProgress);
    } else {
      applySyncedLastView(dbSettings, dbProgress, localBooks, lessonProgress);
    }

    // Flashcards
    if (dbCards.length > 0) {
      // An answer still waiting in the outbox is newer than the account's copy.
      const localCards = overlayPendingCards(dbCards.map(dbCardToFlashcard));
      setCards(localCards);
      // The mirror has to be written too. Cards created server-side — every
      // word of a photographed dictionary batch — existed only in Supabase
      // otherwise, so the next launch painted its statistics from a cache that
      // had never heard of them, and a grade would then save that stale list
      // back over itself.
      saveLocalCards(localCards);
    }

    // Profile/settings
    if (dbSettings) {
      const updated: UserProfile = {
        ...getLocalProfile(),
        nativeLanguage: dbSettings.native_language,
        targetLanguage: dbSettings.active_target_lang,
        uiLanguage: dbSettings.ui_language,
        ttsProvider: normalizeTtsProvider(dbSettings.tts_provider),
        // Before the column exists the account has no voices to speak of, so
        // whatever this device already chose stands.
        ttsVoices: dbSettings.tts_voices ?? getLocalProfile().ttsVoices,
        ttsModels: dbSettings.tts_models ?? getLocalProfile().ttsModels,
        readingMinutes: dbSettings.reading_minutes ?? 0,
        booksStarted: dbSettings.books_started ?? 0,
        booksFinished: dbSettings.books_finished ?? 0,
        savedItems: dbCards.length,
        cardFilters: dbSettings.card_filters ?? getLocalProfile().cardFilters,
        // Before the column exists the account has no preference set, so
        // whatever this device already chose (or the "gemini" default) stands.
        liveTranslateProvider: dbSettings.live_translate_provider
          ? normalizeLiveTranslateProvider(dbSettings.live_translate_provider)
          : getLocalProfile().liveTranslateProvider,
      };
      setProfile(updated);
      saveLocalProfile(updated);
    }
    setIsRemoteSyncReady(true);
    // Whatever an earlier visit could not deliver, and the trainers' progress.
    void flushCardOutbox(userId);
    void pullProgress();
  }, []);

  /**
   * Re-reads the cards and their per-direction schedules from the account.
   *
   * loadData runs once per identity, so a phone or an installed window left
   * open for a day kept painting yesterday's queue while another device had
   * already worked through it: three screens, three different "due" numbers.
   * This is the cheap half of that load — no books, no last view, nothing that
   * could move the learner to another screen — run whenever the app comes back
   * into view. A local review newer than the server's copy wins, the same rule
   * the variant merge uses, so an answer given offline is not lost.
   */
  const refreshCardProgress = useCallback(async (userId: string) => {
    const [dbCards, dbVariantProgress] = await Promise.all([
      sbGetFlashcards(userId),
      sbGetCardVariantProgress(userId),
    ]);
    // A failed read comes back empty; replacing the deck with nothing would
    // be far worse than showing it stale.
    if (dbCards.length === 0) return;

    const merged = mergeCardVariantProgress(
      getCardVariantProgressMap(),
      variantRowsToState(dbVariantProgress ?? []),
    );
    saveCardVariantProgressMap(merged);

    const localById = new Map(getLocalCards().map((card) => [card.id, card]));
    const reviewedMs = (card?: Flashcard) => (card?.lastReviewedAt ? Date.parse(card.lastReviewedAt) || 0 : 0);
    const ahead: Flashcard[] = [];
    const nextCards = overlayPendingCards(dbCards.map(dbCardToFlashcard).map((remote) => {
      const local = localById.get(remote.id);
      if (local && reviewedMs(local) > reviewedMs(remote)) {
        ahead.push(local);
        return local;
      }
      return remote;
    }));
    saveLocalCards(nextCards);
    setCards(nextCards);
    setProgressRevision((n) => n + 1);
    // A local answer the account never received is sent now rather than only
    // being kept here, so the other devices get it too.
    for (const card of ahead) void pushCard(userId, card);
    void flushCardOutbox(userId);
    void pullProgress().then(() => setProgressRevision((n) => n + 1));
  }, []);

  useEffect(() => {
    if (!user) return;
    const userId = user.id;
    let lastRun = Date.now();
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      // Focus and visibility often fire together; one fetch per half minute is plenty.
      if (Date.now() - lastRun < 30_000) return;
      lastRun = Date.now();
      void refreshCardProgress(userId);
    };
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener("online", refresh);
    return () => {
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [user, refreshCardProgress]);

  useEffect(() => {
    if (authLoading) return;

    // Only (re)load when the *identity* actually changes. onAuthStateChange emits a
    // fresh `user` object on token refresh / tab focus with the same id; reloading
    // then would re-run applySyncedLastView and snap the reader to the saved position.
    const identity = user ? `user:${user.id}` : "guest";
    if (loadedIdentityRef.current === identity) return;
    loadedIdentityRef.current = identity;

    if (user) {
      void loadData(user.id);
      // Trainer answers recorded offline or before a reload go out now.
      window.setTimeout(() => void flushTrainingEvents(), 3000);
    } else {
      // Not logged in → switch namespace to guest
      stopProgressSync();
      setLocalNamespace("guest");

      void (async () => {
        const [guestBooks, guestCards] = await Promise.all([getLocalBooks(), hydrateLocalCards()]);
        const lastView = getLocalLastView();
        setBooks(guestBooks.filter((b) => !b.sharedBookId));
        setCards(guestCards);
        setProfile(getLocalProfile());
        
        if (lastView?.section === "reader" && lastView.bookId) {
          const lastBook = guestBooks.find((book) => book.id === lastView.bookId);
          if (lastBook) {
            setActiveBook(lastBook);
            setSection("reader");
          } else {
            setActiveBook(null);
            setSection("books");
          }
        } else if (lastView?.section && ["home", "discover", "books", "cards", "verbs", "settings"].includes(lastView.section)) {
          const lastBook = lastView.bookId ? guestBooks.find((b) => b.id === lastView.bookId) : null;
          setActiveBook(lastBook ?? null);
          setSection(lastView.section as AppSection);
        } else {
          setActiveBook(null);
          setSection("home");
        }
        setIsHydrated(true);
      })();
    }
  }, [user, authLoading, loadData]);

  // ─── Handlers ─────────────────────────────────────────────────────────────

  /**
   * Open a book, fetching its text if the shelf only holds its metadata.
   *
   * The shelf deliberately carries no paragraphs (see loadUserData), so this is
   * where a book actually becomes readable. The fetched text is cached both in
   * state and in IndexedDB, so re-opening it later — or opening it offline —
   * costs nothing.
   */
  async function handleOpenBook(book: Book) {
    setReaderOrigin(section === "reader" ? readerOrigin : section);

    if (book.paragraphs.length > 0) {
      setActiveBook(book);
      setSection("reader");
      return;
    }

    setOpeningBookId(book.id);
    try {
      const chapters = await sbGetChapters(book.id);
      const paragraphs = chapters.flatMap((c) => c.paragraphs);
      const loaded: Book = { ...book, paragraphs };
      setBooks((prev) => prev.map((b) => (b.id === book.id ? loaded : b)));
      void saveLocalBook(loaded);
      setActiveBook(loaded);
      setSection("reader");
    } catch (err) {
      console.error("handleOpenBook:", err);
      // Better an empty reader with a retry than a dead tap.
      setActiveBook(book);
      setSection("reader");
    } finally {
      setOpeningBookId(null);
    }
  }

  /**
   * Open a saved homework set — its own view, not the reader, since it is
   * filled in rather than read. The exercises come back from the same
   * shared-books chapters endpoint every generated lesson uses (its
   * "paragraphs" column just happens to hold exercise objects here instead of
   * prose), re-validated with parseExercise rather than trusted as-is. Prior
   * answers, if any, come from user_lesson_progress the same way reading
   * position does for a book.
   */
  async function handleOpenHomework(sharedBook: { id: string; title: string; language: string; metadata: Record<string, unknown> }) {
    setReaderOrigin(section === "reader" ? readerOrigin : section);
    setOpeningBookId(sharedBook.id);
    try {
      const [chaptersRes, progressRes] = await Promise.all([
        freshFetch(`/api/shared-books/${sharedBook.id}/chapters`, { headers: await sbAuthHeaders() }),
        freshFetch("/api/lesson-progress", { headers: await sbAuthHeaders() }),
      ]);
      const chaptersData = await chaptersRes.json() as { paragraphs?: unknown[] };
      const parsedExercises = (chaptersData.paragraphs ?? [])
        .map(parseExercise)
        .filter((e): e is HomeworkExercise => e !== null);
      const exercises = assignHomeworkAnswerKeys(parsedExercises);

      const progressData = await progressRes.json() as {
        progress?: Array<{ shared_book_id: string; answers?: Partial<HomeworkAnswers> }>;
      };
      const row = progressData.progress?.find((p) => p.shared_book_id === sharedBook.id);
      const initialAnswers: HomeworkAnswers = {
        items: row?.answers?.items ?? {},
        conjugations: row?.answers?.conjugations ?? {},
        sortSelections: row?.answers?.sortSelections ?? {},
      };

      setActiveHomework({
        book: {
          id: sharedBook.id,
          title: sharedBook.title,
          description: String(sharedBook.metadata?.description ?? ""),
          sourceKind: String(sharedBook.metadata?.source_kind ?? ""),
          homeworkDate: String(sharedBook.metadata?.homework_date ?? ""),
          targetLanguage: sharedBook.language,
          nativeLanguage: profile.nativeLanguage,
        },
        exercises,
        initialAnswers,
      });
      setSection("homework");
    } catch (err) {
      console.error("handleOpenHomework:", err);
      alert("Не удалось загрузить домашнее задание.");
    } finally {
      setOpeningBookId(null);
    }
  }

  /**
   * "Train this pack": open the card module narrowed to exactly that pack's
   * cards — a photographed page, or a set of phrases an assistant built — and
   * set up the way the pack itself asks to be trained, where it says.
   *
   * The batch is handed over as session state, not written into the saved
   * filters. It used to overwrite them, which left the deck pinned to one
   * finished page and lost whatever the learner had configured for their own
   * training — see resolveCardFilters.
   */
  function handleTrainWords(batch: TrainBatch) {
    setTrainBatch(batch);
    setCardsInitialTab("train");
    setSection("cards");
  }

  function handleAddCard(card: Flashcard) {
    saveLocalCard(card);
    setCards((prev) => [card, ...prev]);
    const updatedProfile = { ...profile, savedItems: profile.savedItems + 1 };
    saveLocalProfile(updatedProfile);
    setProfile(updatedProfile);
  }

  function handleUpdateCard(card: Flashcard) {
    saveLocalCard(card);
    setCards((prev) => prev.map((c) => (c.id === card.id ? card : c)));
    if (user) void pushCard(user.id, card);
  }

  function handleDeleteCard(id: string) {
    deleteLocalCard(id);
    setCards((prev) => prev.filter((c) => c.id !== id));
    const newCount = Math.max(0, profile.savedItems - 1);
    const updatedProfile = { ...profile, savedItems: newCount };
    saveLocalProfile(updatedProfile);
    setProfile(updatedProfile);
    if (user) {
      void pushCardDeletes(user.id, [id]);
    }
  }

  /**
   * Delete a whole group of cards at once.
   *
   * The dictionary screen's only way to remove a pack that never became a pack
   * row — it is nothing but these cards, so removing it is removing them.
   */
  function handleDeleteCards(ids: string[]) {
    if (ids.length === 0) return;
    deleteLocalCards(ids);
    const idsToDelete = new Set(ids);
    const newCount = Math.max(0, profile.savedItems - ids.length);
    const updatedProfile = { ...profile, savedItems: newCount };
    saveLocalProfile(updatedProfile);
    startTransition(() => {
      setCards((prev) => prev.filter((c) => !idsToDelete.has(c.id)));
      setProfile(updatedProfile);
    });
    if (user) {
      void pushCardDeletes(user.id, ids);
    }
  }

  function handleProfileChange(updated: UserProfile) {
    setProfile(updated);
  }

  const handleReloadCards = useCallback(async () => {
    if (!user) return;
    try {
      const dbCards = await sbGetFlashcards(user.id);
      if (dbCards) {
        const localCards = dbCards.map(dbCardToFlashcard);
        setCards(localCards);
        saveLocalCards(localCards);
      }
    } catch {
      // ignore network errors
    }
  }, [user]);

  function handleProgressUpdate(updated: Book) {
    setBooks((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    if (activeBook?.id === updated.id) setActiveBook(updated);
  }

  function handleReaderProgressSync(progress: ReaderProgressSnapshot) {
    setReaderProgressByBook((prev) => ({ ...prev, [progress.bookId]: progress }));
  }

  function handleBooksChange(updated: Book[]) {
    setBooks(updated);
    if (activeBook && !updated.find((b) => b.id === activeBook.id)) {
      setActiveBook(null);
      if (section === "reader") setSection("books");
    }
  }

  function setDownloadTask(bookId: number, patch: Partial<DownloadTask>) {
    setDownloadTasks((prev) => ({
      ...prev,
      [bookId]: {
        bookId,
        title: patch.title ?? prev[bookId]?.title ?? "",
        progress: patch.progress ?? prev[bookId]?.progress ?? 0,
        status: patch.status ?? prev[bookId]?.status ?? "downloading",
        message: patch.message ?? prev[bookId]?.message ?? "",
        bookLocalId: patch.bookLocalId ?? prev[bookId]?.bookLocalId,
      },
    }));
  }

  async function handleCatalogDownload(bookInfo: CatalogBook) {
    const existing = books.find((item) => item.title.toLowerCase() === bookInfo.title.toLowerCase());
    if (existing) {
      handleOpenBook(existing);
      return;
    }

    const existingTask = downloadTasks[bookInfo.id];
    if (existingTask?.status === "downloading" || existingTask?.status === "parsing" || existingTask?.status === "saving") return;

    setDownloadTask(bookInfo.id, {
      title: bookInfo.title,
      progress: 2,
      status: "downloading",
      message: DOWNLOAD_START_MESSAGE,
    });

    try {
      const textKey = Object.keys(bookInfo.formats).find((key) => key.startsWith("text/plain"));
      if (!textKey) throw new Error(BOOK_TEXT_UNAVAILABLE_ERROR);

      const textUrl = bookInfo.formats[textKey].replace("http://", "https://");
      const res = await fetch(`/api/books/proxy?url=${encodeURIComponent(textUrl)}`);
      if (!res.ok) throw new Error(BOOK_TEXT_DOWNLOAD_ERROR);

      const total = Number(res.headers.get("content-length") ?? 0);
      const reader = res.body?.getReader();
      const chunks: Uint8Array[] = [];
      let received = 0;

      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            received += value.byteLength;
            const progress = total > 0 ? Math.round((received / total) * 68) : Math.min(68, 12 + Math.round(received / 50000));
            setDownloadTask(bookInfo.id, {
              progress,
              status: "downloading",
              message: total > 0 ? `${DOWNLOADED_MESSAGE} ${Math.min(100, Math.round((received / total) * 100))}%` : DOWNLOADING_TEXT_MESSAGE,
            });
          }
        }
      } else {
        chunks.push(new Uint8Array(await res.arrayBuffer()));
      }

      setDownloadTask(bookInfo.id, { progress: 72, status: "parsing", message: PARSING_TEXT_MESSAGE });
      const blob = new Blob(chunks.map((chunk) => chunk.slice().buffer), { type: "text/plain" });
      const file = new File([blob], `${bookInfo.title}.txt`, { type: "text/plain" });
      const paragraphs = await parseBook(file);
      if (paragraphs.length === 0) throw new Error(EMPTY_BOOK_ERROR);

      const langMap: Record<string, string> = {
        deu: "de",
        eng: "en",
        spa: "es",
        fra: "fr",
        ita: "it",
        rus: "ru",
      };
      const detectedLang = langMap[franc(paragraphs.slice(0, 50).join(" "))] || bookInfo.languages?.[0] || "en";
      const bookId = crypto.randomUUID();
      const author = bookInfo.authors?.[0]?.name || UNKNOWN_AUTHOR;
      const coverKey = Object.keys(bookInfo.formats).find((key) => key.startsWith("image/jpeg"));
      const coverUrl = coverKey ? bookInfo.formats[coverKey].replace("http://", "https://") : null;
      const coverColor = pickColor(bookInfo.title);

      const newBook: Book = {
        id: bookId,
        title: bookInfo.title,
        author,
        language: detectedLang,
        format: "txt",
        progress: 0,
        paragraphIndex: 0,
        chapterTitle: START_CHAPTER,
        lastReadAt: new Date().toLocaleDateString("ru"),
        coverColor,
        coverUrl,
        paragraphs,
        sourceType: "gutenberg",
      };

      setDownloadTask(bookInfo.id, { progress: 88, status: "saving", message: SAVING_TO_LIBRARY_MESSAGE });
      saveLocalBook(newBook);
      setBooks((prev) => [newBook, ...prev]);

      if (user) {
        const savedId = await sbUpsertBook({
          id: bookId,
          user_id: user.id,
          title: bookInfo.title,
          author,
          language: detectedLang,
          format: "txt",
          file_path: `${bookInfo.id}.txt`,
          cover_url: coverUrl,
          total_chars: paragraphs.join("").length,
          cover_color: coverColor,
          source_type: "gutenberg",
        });

        if (savedId) {
          await sbUpsertChapter({
            id: crypto.randomUUID(),
            user_id: user.id,
            book_id: savedId,
            chapter_index: 0,
            title: START_CHAPTER,
            paragraphs,
            plain_text: paragraphs.join("\n"),
            char_count: paragraphs.join("").length,
          });
        }
      }

      setDownloadTask(bookInfo.id, {
        progress: 100,
        status: "done",
        message: BOOK_IN_LIBRARY_MESSAGE,
        bookLocalId: newBook.id,
      });
    } catch (err) {
      setDownloadTask(bookInfo.id, {
        progress: 0,
        status: "error",
        message: err instanceof Error ? err.message : DOWNLOAD_ERROR_MESSAGE,
      });
    }
  }

  async function handleNavigateLesson(sharedBookId: string) {
    try {
      const book = activeBook;
      const lessonCtx = book?.lessonContext;
      if (!lessonCtx) return;

      // Find neighbor lesson in the same course context
      const targetLesson = lessonCtx.prevLesson?.sharedBookId === sharedBookId
        ? lessonCtx.prevLesson
        : lessonCtx.nextLesson?.sharedBookId === sharedBookId
        ? lessonCtx.nextLesson
        : null;

      if (!targetLesson) return;

      // Fetch paragraphs for the target lesson. Generated lessons are private,
      // so the auth token has to be sent here too.
      const headers = await sbAuthHeaders();
      const res = await freshFetch(`/api/shared-books/${sharedBookId}/chapters`, { headers });
      const data = await res.json() as { paragraphs?: string[] };
      const paragraphs = data.paragraphs ?? [];
      if (paragraphs.length === 0) return;

      // Fetch the book metadata
      const metaRes = await freshFetch(`/api/shared-books?course_id=${lessonCtx.courseId}`, { headers });
      const metaData = await metaRes.json() as { books?: Array<{ id: string; title: string; author: string | null; language: string; cefr_level: string | null; source_type: string; course_id: string | null; course_title: string | null; lesson_order: number | null; cover_url: string | null; metadata: Record<string, unknown> }> };
      const courseBooks = metaData.books ?? [];
      const targetMeta = courseBooks.find((b) => b.id === sharedBookId);
      if (!targetMeta) return;

      const courseIdx = courseBooks.findIndex((b) => b.id === sharedBookId);
      const prevBook = courseIdx > 0 ? courseBooks[courseIdx - 1] : undefined;
      const nextBook = courseIdx < courseBooks.length - 1 ? courseBooks[courseIdx + 1] : undefined;

      const newBook: Book = {
        id: sharedBookId,
        title: targetMeta.title,
        author: targetMeta.author ?? "Учебный материал",
        language: targetMeta.language,
        format: "txt",
        progress: 0,
        paragraphIndex: 0,
        chapterTitle: targetMeta.title,
        lastReadAt: new Date().toLocaleDateString("ru"),
        coverColor: (targetMeta.metadata?.cover_color as string) ?? "#3a5c8a",
        coverUrl: targetMeta.cover_url,
        paragraphs,
        cefrLevel: (targetMeta.cefr_level as Book["cefrLevel"]) ?? null,
        sourceType: targetMeta.source_type as Book["sourceType"],
        sharedBookId,
        lessonContext: {
          courseId: targetMeta.course_id ?? "standalone",
          courseTitle: targetMeta.course_title ?? "Учебные материалы",
          sharedBookId,
          lessonOrder: targetMeta.lesson_order ?? courseIdx,
          totalLessons: courseBooks.length,
          prevLesson: prevBook ? { sharedBookId: prevBook.id, title: prevBook.title } : undefined,
          nextLesson: nextBook ? { sharedBookId: nextBook.id, title: nextBook.title } : undefined,
        },
      };

      setActiveBook(newBook);
    } catch (err) {
      console.error("handleNavigateLesson:", err);
    }
  }

  const handleFindVideos = useCallback((query: string, lang?: string) => {
    setDiscoverInitialTab("videos");
    setDiscoverVideoQuery(query);
    setDiscoverVideoLang(lang ?? profile.targetLanguage ?? "de");
    setSection("discover");
  }, [profile.targetLanguage]);

  // The other screens' code is fetched while the first one is being looked
  // at, so a tab tapped a moment later opens without a wait.
  useEffect(() => {
    if (!isHydrated) return;
    return preloadScreens();
  }, [isHydrated]);

  // The voice chat keeps its state between openings, so once opened it stays
  // mounted — but there is no reason to load it before the first call.
  const [liveChatMounted, setLiveChatMounted] = useState(false);
  if (isLiveChatOpen && !liveChatMounted) setLiveChatMounted(true);

  // ─── Render ───────────────────────────────────────────────────────────────

  if (authLoading || !isHydrated) {
    return (
      <div style={{ display: "flex", alignItems: "center", justifyContent: "center", minHeight: "100svh" }}>
        <div className="auth-spinner-wrap">
          <div className="auth-spinner-ring" />
        </div>
      </div>
    );
  }
  
  const lastBook = activeBook ?? books[0] ?? null;

  return (
    <AppShell
      activeSection={section}
      onSectionChange={(next) => {
        // Leaving the card module by any route clears the "arrived to train a
        // batch" flag, so a later visit restores the learner's own filters
        // instead of silently resetting them again.
        if (next !== "cards") { setCardsInitialTab(null); setTrainBatch(null); }
        setPreviewCard(null);
        setSection(next);
      }}
    >
      <QuickWordPreview nativeLanguage={profile.nativeLanguage} targetLanguage={profile.targetLanguage} />
      <WordContextMenu cards={cards} />
      {section === "home" && (
        <HomeDashboard
          cards={cards}
          books={books}
          profile={profile}
          progressRevision={progressRevision}
          onOpenTrainer={(trainer) => {
            if (trainer === "cards") { setTrainBatch(null); setCardsInitialTab("train"); }
            setSection(trainer);
          }}
          onOpenBook={(book) => void handleOpenBook(book)}
          onOpenTests={() => { setDiscoverInitialTab("tests"); setSection("discover"); }}
          onOpenLiveChat={() => setIsLiveChatOpen(true)}
          onOpenLiveTranslate={() => setSection("live-translate")}
        />
      )}

      {section === "live-translate" && <LiveTranslateView onBack={() => setSection("home")} profile={profile} />}

      {section === "books" && (
        <LibraryView
          books={books}
          openingBookId={openingBookId}
          activeBookId={activeBook?.id ?? null}
          onBooksChange={handleBooksChange}
          onOpenBook={(book) => void handleOpenBook(book)}
          onNavigate={setSection}
          defaultLanguage={profile.targetLanguage}
        />
      )}

      {section === "discover" && (
        <DiscoverView
          books={books}
          cards={cards}
          profile={profile}
          onBooksChange={handleBooksChange}
          onOpenBook={(book) => void handleOpenBook(book)}
          onOpenHomework={(sb) => void handleOpenHomework(sb)}
          openingBookId={openingBookId}
          downloadTasks={downloadTasks}
          onDownloadBook={(book) => void handleCatalogDownload(book)}
          onAddCard={handleAddCard}
          onReloadCards={handleReloadCards}
          onFindVideos={handleFindVideos}
          initialTab={discoverInitialTab}
          initialVideoQuery={discoverVideoQuery}
          initialVideoLang={discoverVideoLang}
          initialPack={discoverPack}
          onPackConsumed={() => setDiscoverPack(null)}
        />
      )}

      {section === "reader" && lastBook ? (
        <ReaderView
          book={lastBook}
          profile={profile}
          cards={cards}
          onBack={() => setSection(readerOrigin)}
          onAddCard={handleAddCard}
          onProgressUpdate={handleProgressUpdate}
          onProfileChange={handleProfileChange}
          initialProgress={readerProgressByBook[lastBook.id] ?? null}
          onReaderProgressSync={handleReaderProgressSync}
          onNavigateLesson={lastBook.lessonContext ? handleNavigateLesson : undefined}
          onOpenLiveChatForText={(text) => {
            setLiveChatTextContext({ text });
            setIsLiveChatOpen(true);
          }}
          onFindVideos={handleFindVideos}
        />
      ) : null}

      {section === "homework" && activeHomework ? (
        <HomeworkView
          book={activeHomework.book}
          exercises={activeHomework.exercises}
          initialAnswers={activeHomework.initialAnswers}
          cards={cards}
          onAddCard={handleAddCard}
          onBack={() => {
            setActiveHomework(null);
            setDiscoverInitialTab("lessons");
            setSection("discover");
          }}
        />
      ) : null}

      {section === "cards" && (
        <CardsView
          cards={cards}
          initialTab={cardsInitialTab}
          trainBatch={trainBatch}
          previewCardId={previewCard?.id ?? null}
          onClosePreview={() => {
            const from = previewCard?.from ?? "cards";
            setPreviewCard(null);
            setSection(from);
          }}
          progressRevision={progressRevision}
          onExitBatch={() => setTrainBatch(null)}
          onBack={() => { setCardsInitialTab(null); setTrainBatch(null); setSection("practice"); }}
          onAddCard={handleAddCard}
          onUpdateCard={handleUpdateCard}
          onDeleteCard={handleDeleteCard}
          onDeleteCards={handleDeleteCards}
          onFindVideos={handleFindVideos}
        />
      )}

      {section === "dictionary" && (
        <DictionaryView
          cards={cards}
          profile={profile}
          onAddCard={handleAddCard}
          onTrainWords={handleTrainWords}
          onReloadCards={handleReloadCards}
          onDeleteCards={handleDeleteCards}
          onCreateFromPack={(pack) => { setDiscoverPack(pack); setSection("discover"); }}
        />
      )}

      {section === "practice" && (
        <PracticeView
          cards={cards}
          profile={profile}
          onOpenCards={() => setSection("cards")}
          onOpenVerbs={() => setSection("verbs")}
          onOpenNouns={() => setSection("nouns")}
          onOpenOtherPos={() => setSection("otherpos")}
          onOpenPronouns={() => setSection("pronouns")}
          onOpenReflexives={() => setSection("reflexives")}
          onOpenVerbPreps={() => setSection("verbpreps")}
          onOpenArticles={() => setSection("articles")}
        />
      )}

      {section === "verbs" && (
        <VerbsView
          profile={profile}
          onBack={() => setSection("practice")}
        />
      )}

      {section === "nouns" && (
        <NounsView
          profile={profile}
          onBack={() => setSection("practice")}
        />
      )}

      {section === "otherpos" && (
        <OtherPosView
          profile={profile}
          onBack={() => setSection("practice")}
        />
      )}

      {section === "pronouns" && (
        <PronounsView onBack={() => setSection("practice")} />
      )}

      {section === "reflexives" && (
        <ReflexiveView onBack={() => setSection("practice")} />
      )}

      {section === "verbpreps" && (
        <GrammarView key="verb_prepositions" trainer="verb_prepositions" onBack={() => setSection("practice")} />
      )}

      {section === "articles" && (
        <GrammarView key="articles_cases" trainer="articles_cases" onBack={() => setSection("practice")} />
      )}

      {section === "settings" && (
        <SettingsView
          profile={profile}
          onProfileChange={handleProfileChange}
          onNavigate={setSection}
        />
      )}

      {section === "auth" && (
        <AuthScreen
          onBack={() => setSection("settings")}
        />
      )}
      <AudioScrubber />
      {liveChatMounted && <LiveChatModal
        isOpen={isLiveChatOpen}
        nativeLanguage={profile.nativeLanguage}
        targetLanguage={profile.targetLanguage}
        textContext={liveChatTextContext}
        cards={cards}
        onAddCard={handleAddCard}
        onClose={() => { setIsLiveChatOpen(false); setLiveChatTextContext(null); }}
        onOpenSettings={() => { setIsLiveChatOpen(false); setLiveChatTextContext(null); setSection("settings"); }}
      />}
    </AppShell>
  );
}

// ─── Root export ─────────────────────────────────────────────────────────────

export default function Page() {
  return (
    <AuthProvider>
      <AppInner />
    </AuthProvider>
  );
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function variantRowsToState(rows: DbCardVariantProgress[]): Record<string, CardVariantState> {
  const state: Record<string, CardVariantState> = {};
  for (const row of rows) {
    state[row.flashcard_id] = {
      ...state[row.flashcard_id],
      [row.variant]: {
        status: row.status as Flashcard["status"],
        repetitions: row.repetitions,
        lapses: row.lapses,
        intervalDays: row.interval_days,
        easeFactor: row.easiness_factor,
        dueAt: row.next_review_at,
        lastReviewedAt: row.last_reviewed_at,
        stability: row.stability ?? null,
        difficulty: row.difficulty ?? null,
      },
    };
  }
  return state;
}

function dbCardToFlashcard(c: DbFlashcard): Flashcard {
  return {
    id: c.id,
    type: c.selection_type || "word",
    front: c.front,
    back: c.back,
    source: c.source_book_title ?? "",
    addedAt: c.created_at,
    status: (c.status as Flashcard["status"]) || "new",
    repetitions: c.repetitions ?? 0,
    lapses: c.lapses ?? 0,
    intervalDays: c.interval_days ?? 0,
    easeFactor: c.easiness_factor ?? 2.5,
    dueAt: c.next_review_at || c.created_at || new Date().toISOString(),
    lastReviewedAt: c.last_reviewed_at || null,
    stability: c.stability ?? null,
    difficulty: c.difficulty ?? null,
    sourceBookId: c.source_book_id || null,
    sourceBookTitle: c.source_book_title || null,
    cefr: c.cefr ?? null,
  };
}

function dbBookToBook(db: DbBook, paragraphs: string[], paragraphIndex: number, progress: number): Book {
  return {
    id: db.id,
    title: db.title,
    author: db.author ?? UNKNOWN_AUTHOR,
    language: db.language,
    format: db.format,
    progress: Number(progress),
    paragraphIndex,
    chapterTitle: DEFAULT_CHAPTER_TITLE,
    lastReadAt: new Date(db.created_at).toLocaleDateString("ru"),
    coverColor: db.cover_color,
    coverUrl: db.cover_url,
    paragraphs,
    cefrLevel: db.cefr_level,
    sourceType: db.source_type,
  };
}
