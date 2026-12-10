import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Menu,
  RotateCcw,
  Smile,
  Sparkles,
  Star,
  Volume2,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { TranslationDictionary } from '../../i18n/translations';
import { progressService, type SrsQuality } from '../../services/progressService';
import type {
  CurriculumSection,
  CurriculumSequence,
  LevelCurriculum,
  LevelId,
  PracticeItem,
  UiLanguage,
} from '../../types/curriculum';
import type { LearnerProfile, SectionExitFeedback } from '../../types/learner';
import { LtrText } from '../common/LtrText';
import { SpacedRepetitionReview } from './SpacedRepetitionReview';
import { VocabularyFlashcardDeck } from './VocabularyFlashcardDeck';

interface LessonWorkspaceProps {
  curriculum: LevelCurriculum;
  profile: LearnerProfile;
  uiLanguage: UiLanguage;
  initialTab?: 'lessons' | 'review';
  initialSequenceIndex?: number;
  initialSectionIndex?: number;
  onSpeak: (text: string) => void;
  onPlayTap: () => void;
  onPlaySuccess: () => void;
  onReviewWord: (wordId: string, levelId: LevelId, quality: SrsQuality) => void;
  onCompleteSection: (
    levelId: LevelId,
    sectionId: string,
    wordIds: string[],
    xpEarned: number,
    starsEarned: number,
    exitFeedback?: Omit<SectionExitFeedback, 'updatedAt'>
  ) => void;
  onExit: () => void;
  t: TranslationDictionary;
}

type LessonStep = 0 | 1 | 2 | 3;

interface BookLessonEntry {
  pageNumber: number;
  seqIndex: number;
  secIndex: number;
  sequence: CurriculumSequence;
  section: CurriculumSection;
}

function buildFallbackPractice(section: CurriculumSection): PracticeItem[] {
  if (section.practiceItems && section.practiceItems.length > 0) {
    return section.practiceItems;
  }
  const items: PracticeItem[] = [];
  const words = section.vocabulary;
  for (let i = 0; i < Math.min(3, words.length); i++) {
    const target = words[i];
    const distractors = words
      .filter((w) => w.id !== target.id)
      .slice(0, 2)
      .map((w) => w.word);
    if (distractors.length >= 1) {
      items.push({
        id: `${section.id}-auto-${i}`,
        kind: 'meaning',
        promptEn: `Which word means "${target.arabicHint}"?`,
        promptAr: 'اختر الكلمة الإنجليزية المناسبة:',
        options: [target.word, ...distractors],
        correctAnswer: target.word,
      });
    }
  }
  return items;
}

export function LessonWorkspace({
  curriculum,
  profile,
  uiLanguage,
  initialTab = 'lessons',
  initialSequenceIndex = 0,
  initialSectionIndex = 0,
  onSpeak,
  onPlayTap,
  onPlaySuccess,
  onReviewWord,
  onCompleteSection,
  onExit,
  t,
}: LessonWorkspaceProps) {
  const bookLessons = useMemo<BookLessonEntry[]>(() => {
    const entries: BookLessonEntry[] = [];
    curriculum.sequences.forEach((sequence, seqIndex) => {
      sequence.sections.forEach((section, secIndex) => {
        entries.push({
          pageNumber: entries.length + 1,
          seqIndex,
          secIndex,
          sequence,
          section,
        });
      });
    });
    return entries;
  }, [curriculum.sequences]);

  const resolveInitialPageIndex = (seqIdx: number, secIdx: number) => {
    const found = bookLessons.findIndex(
      (item) => item.seqIndex === seqIdx && item.secIndex === secIdx
    );
    return found >= 0 ? found : 0;
  };

  const [activeTab, setActiveTab] = useState<'lessons' | 'review'>(initialTab);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [lessonPageIdx, setLessonPageIdx] = useState(() =>
    resolveInitialPageIndex(initialSequenceIndex, initialSectionIndex)
  );
  const [step, setStep] = useState<LessonStep>(0);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [showGrammarHint, setShowGrammarHint] = useState(false);
  const [step1MobilePane, setStep1MobilePane] = useState<'context' | 'check'>('context');

  // Sub-page indices inside steps 1, 2, 3 so content never stacks tall
  const [contextMediaTab, setContextMediaTab] = useState<'listen' | 'read'>('listen');
  const [compIdx, setCompIdx] = useState(0);
  const [practiceIdx, setPracticeIdx] = useState(0);
  const [miniIdx, setMiniIdx] = useState(0);

  const [compAnswers, setCompAnswers] = useState<Record<string, number>>({});
  const [practiceAnswers, setPracticeAnswers] = useState<Record<string, string>>({});
  const [miniCheckAnswers, setMiniCheckAnswers] = useState<Record<string, string>>({});
  const [learnedNote, setLearnedNote] = useState('');
  const [needHelpNote, setNeedHelpNote] = useState('');
  const [feeling, setFeeling] = useState<'happy' | 'unsure' | 'excited'>('happy');
  const [sectionJustCompleted, setSectionJustCompleted] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setIsDesktop(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setLessonPageIdx(resolveInitialPageIndex(initialSequenceIndex, initialSectionIndex));
    setStep(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSequenceIndex, initialSectionIndex]);

  useEffect(() => {
    setLessonPageIdx(0);
    setStep(0);
  }, [curriculum.levelId]);

  const safeLessonIdx = Math.min(lessonPageIdx, Math.max(0, bookLessons.length - 1));
  const activeEntry = bookLessons[safeLessonIdx];
  const sequence = activeEntry?.sequence;
  const section = activeEntry?.section;

  useEffect(() => {
    setCompAnswers({});
    setPracticeAnswers({});
    setMiniCheckAnswers({});
    setSectionJustCompleted(false);
    setLearnedNote(section?.titleEn ?? '');
    setNeedHelpNote('');
    setFeeling('happy');
    setCompIdx(0);
    setPracticeIdx(0);
    setMiniIdx(0);
    setStep1MobilePane('context');
    setShowGrammarHint(false);
    setContextMediaTab(section?.listeningScript ? 'listen' : 'read');
  }, [section?.id, section?.titleEn, section?.listeningScript]);

  const allLevelWordIds = useMemo(() => {
    const ids = new Set<string>();
    for (const seq of curriculum.sequences) {
      for (const sec of seq.sections) {
        for (const w of sec.vocabulary) {
          ids.add(w.id);
        }
      }
    }
    return Array.from(ids);
  }, [curriculum.sequences]);

  const dueCount = useMemo(
    () => progressService.getDueVocabularyIds(profile, allLevelWordIds).queueIds.length,
    [profile, allLevelWordIds]
  );

  const practiceItems = useMemo(
    () => (section ? buildFallbackPractice(section) : []),
    [section]
  );

  const miniCheckItems = useMemo(() => {
    if (!section) return [];
    const words = section.vocabulary;
    return words.slice(0, Math.min(3, words.length)).map((target, idx) => {
      const distractors = words
        .filter((w) => w.id !== target.id)
        .slice(0, 2)
        .map((w) => w.word);
      const options = [target.word, ...distractors];
      const rotated =
        options.length === 3 && idx % 3 === 1
          ? [options[1], options[0], options[2]]
          : options.length === 3 && idx % 3 === 2
            ? [options[1], options[2], options[0]]
            : options;
      return {
        id: `${section.id}-mini-${target.id}`,
        target,
        options: rotated,
      };
    });
  }, [section]);

  if (!activeEntry || !sequence || !section) return null;

  const isSectionCompleted = profile.stats.completedSectionIds.includes(section.id);

  const getSequenceTitle = (seq: CurriculumSequence) =>
    uiLanguage === 'ar' ? seq.titleAr : uiLanguage === 'fr' ? seq.titleFr : seq.titleEn;

  const getSectionTitle = (sec: CurriculumSection) =>
    uiLanguage === 'ar' ? sec.titleAr : uiLanguage === 'fr' ? sec.titleFr : sec.titleEn;

  const jumpToLessonPage = (targetIdx: number) => {
    if (targetIdx < 0 || targetIdx >= bookLessons.length) return;
    onPlayTap();
    setLessonPageIdx(targetIdx);
    setStep(0);
  };

  const handleSelectComprehension = (qId: string, optionIdx: number, correctIdx: number) => {
    setCompAnswers((prev) => ({ ...prev, [qId]: optionIdx }));
    if (optionIdx === correctIdx) {
      onPlaySuccess();
    } else {
      onPlayTap();
    }
  };

  const handleSelectPractice = (itemId: string, chosen: string, correct: string) => {
    setPracticeAnswers((prev) => ({ ...prev, [itemId]: chosen }));
    if (chosen === correct) {
      onPlaySuccess();
    } else {
      onPlayTap();
    }
  };

  const handleSelectMiniCheck = (itemId: string, chosen: string, correct: string) => {
    setMiniCheckAnswers((prev) => ({ ...prev, [itemId]: chosen }));
    if (chosen === correct) {
      onPlaySuccess();
    } else {
      onPlayTap();
    }
  };

  const miniCorrectCount = miniCheckItems.filter(
    (item) => miniCheckAnswers[item.id] === item.target.word
  ).length;

  const handleCompleteCurrentSection = () => {
    const starsEarned =
      miniCorrectCount === miniCheckItems.length ? 3 : miniCorrectCount >= 1 ? 2 : 1;
    const xpEarned = 30 + miniCorrectCount * 10;
    onPlaySuccess();
    onCompleteSection(
      curriculum.levelId,
      section.id,
      section.vocabulary.map((v) => v.id),
      xpEarned,
      starsEarned,
      {
        learned: learnedNote.trim() || section.titleEn,
        needHelp: needHelpNote.trim() || 'None',
        feeling,
      }
    );
    setSectionJustCompleted(true);
  };

  const hasPrevLesson = safeLessonIdx > 0;
  const hasNextLesson = safeLessonIdx + 1 < bookLessons.length;

  const stepLabels = [
    t.stepDiscoverLabel,
    t.stepContextLabel,
    t.stepPracticeLabel,
    t.stepCheckLabel,
  ];

  const compQuestions = section.comprehensionQuestions ?? [];
  const safeCompIdx = Math.min(compIdx, Math.max(0, compQuestions.length - 1));
  const currentCompQ = compQuestions[safeCompIdx];

  const safePracticeIdx = Math.min(practiceIdx, Math.max(0, practiceItems.length - 1));
  const currentPractice = practiceItems[safePracticeIdx];

  // Step 3 sub-pages: 0..(miniCheckItems.length - 1) are questions, miniCheckItems.length is Exit Ticket
  const totalStep3Pages = miniCheckItems.length + 1;
  const safeMiniIdx = Math.min(miniIdx, totalStep3Pages - 1);
  const currentMiniItem = safeMiniIdx < miniCheckItems.length ? miniCheckItems[safeMiniIdx] : null;

  const hasBothListenAndRead = Boolean(section.listeningScript && section.readingText);
  const stepContextShortLabel =
    uiLanguage === 'ar'
      ? 'الاستماع والقراءة'
      : uiLanguage === 'fr'
        ? 'Écoute & lecture'
        : 'Listen & Read';

  const handleFooterPrev = () => {
    onPlayTap();
    if (step === 3 && safeMiniIdx > 0) {
      setMiniIdx(safeMiniIdx - 1);
    } else if (step === 2 && safePracticeIdx > 0) {
      setPracticeIdx(safePracticeIdx - 1);
    } else if (step === 2) {
      setStep(1);
      if (!isDesktop && compQuestions.length > 0) {
        setStep1MobilePane('check');
        setCompIdx(compQuestions.length - 1);
      }
    } else if (step === 1) {
      if (!isDesktop && compQuestions.length > 0 && step1MobilePane === 'check') {
        if (safeCompIdx > 0) {
          setCompIdx(safeCompIdx - 1);
        } else {
          setStep1MobilePane('context');
        }
      } else if (isDesktop && safeCompIdx > 0) {
        setCompIdx(safeCompIdx - 1);
      } else {
        setStep(0);
      }
    } else if (step > 0) {
      setStep((step - 1) as LessonStep);
    } else if (hasPrevLesson) {
      jumpToLessonPage(safeLessonIdx - 1);
    }
  };

  const handleFooterNext = () => {
    onPlayTap();
    if (step === 0) {
      setStep1MobilePane('context');
      setStep(1);
    } else if (step === 1) {
      if (!isDesktop && compQuestions.length > 0 && step1MobilePane === 'context') {
        setStep1MobilePane('check');
        setCompIdx(0);
      } else if (safeCompIdx + 1 < compQuestions.length) {
        setCompIdx(safeCompIdx + 1);
      } else {
        setStep(2);
      }
    } else if (step === 2 && safePracticeIdx + 1 < practiceItems.length) {
      setPracticeIdx(safePracticeIdx + 1);
    } else if (step < 3) {
      setStep((step + 1) as LessonStep);
    } else if (step === 3 && safeMiniIdx + 1 < totalStep3Pages) {
      setMiniIdx(safeMiniIdx + 1);
    } else if (hasNextLesson) {
      jumpToLessonPage(safeLessonIdx + 1);
    }
  };

  return (
    <div className="flex h-dvh w-full flex-col overflow-hidden bg-[var(--lk-canvas)] text-[var(--lk-text)]">
      {/* Slim Fixed Top Bar: Menu + Exit + Lesson Title + Clean Inline Metrics */}
      <header className="shrink-0 border-b border-[var(--lk-border)] bg-[var(--lk-surface)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2.5 px-3 py-2 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => {
                onPlayTap();
                setDrawerOpen((prev) => !prev);
              }}
              aria-label={t.openMenuLabel}
              title={t.openMenuLabel}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] text-[var(--lk-accent)] hover:border-[var(--lk-accent)] cursor-pointer"
            >
              <Menu className="h-4 w-4" aria-hidden="true" />
            </button>

            <button
              type="button"
              onClick={() => {
                onPlayTap();
                onExit();
              }}
              className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-2.5 sm:px-3 text-xs font-bold text-[var(--lk-text)] hover:border-[var(--lk-accent)] whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
              <span className="hidden sm:inline">{t.backToHubBtn}</span>
            </button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold leading-normal text-[var(--lk-muted)]">
                <LtrText className="font-mono-tabular text-[var(--lk-accent)] uppercase shrink-0">
                  {curriculum.code}
                </LtrText>
                <span aria-hidden="true">·</span>
                <span className="whitespace-nowrap">
                  {t.sequencePrefix} {sequence.number}
                </span>
                <span className="hidden sm:inline truncate">
                  : {getSequenceTitle(sequence)}
                </span>
              </div>
              <h1 className="truncate py-0.5 text-sm sm:text-base font-extrabold leading-normal text-[var(--lk-text)]">
                {t.lessonBookPageLabel} {activeEntry.pageNumber} — {getSectionTitle(section)}
              </h1>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 text-xs font-bold font-mono-tabular">
            <span className="inline-flex items-center gap-1 text-[var(--lk-text)]">
              <Star className="h-4 w-4 shrink-0 text-amber-500" aria-hidden="true" />
              {profile.stats.stars}
            </span>
            <span aria-hidden="true" className="text-[var(--lk-border)]">
              |
            </span>
            <span className="text-[var(--lk-accent)] whitespace-nowrap">
              {profile.stats.xp} XP
            </span>
          </div>
        </div>
      </header>

      {/* Locked Viewport Main Stage (Zero Outer Page Scroll) */}
      <main className="mx-auto flex w-full max-w-6xl flex-1 min-h-0 flex-col overflow-hidden px-3 py-2.5 sm:px-6 sm:py-4">
        {activeTab === 'review' ? (
          <div className="flex-1 min-h-0 overflow-y-auto">
            <SpacedRepetitionReview
              curriculum={curriculum}
              profile={profile}
              uiLanguage={uiLanguage}
              onSpeak={onSpeak}
              onReviewWord={onReviewWord}
              onBackToLessons={() => setActiveTab('lessons')}
              t={t}
            />
          </div>
        ) : (
          <div className="lk-card flex h-full min-h-0 flex-col justify-between gap-2.5 sm:gap-3 p-3.5 sm:p-5 overflow-hidden">
            {/* Slim Lesson Sub-Strip: Page Progress + Grammar Focus (Unboxed on Desktop, Toggle on Mobile) */}
            <div className="shrink-0 space-y-2 border-b border-[var(--lk-border)] pb-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 text-xs font-bold leading-normal">
                  <span className="font-mono-tabular text-[var(--lk-accent)] whitespace-nowrap">
                    {t.lessonBookPageLabel} {activeEntry.pageNumber} / {bookLessons.length}
                  </span>
                  <span aria-hidden="true" className="text-[var(--lk-muted)]">
                    ·
                  </span>
                  <span className="truncate py-0.5 text-[var(--lk-text)]">
                    {stepLabels[step]}
                  </span>
                  {isSectionCompleted && (
                    <CheckCircle2
                      className="h-4 w-4 shrink-0 text-emerald-600"
                      aria-label={t.completedLabel}
                    />
                  )}
                </div>

                {section.grammarFocus.length > 0 && (
                  <>
                    <div className="hidden sm:flex min-w-0 items-center gap-1.5 text-xs text-[var(--lk-muted)]">
                      <span className="font-semibold text-[var(--lk-text)] whitespace-nowrap">
                        {t.grammarHeading}:
                      </span>
                      <LtrText className="truncate max-w-sm lg:max-w-md font-medium">
                        {section.grammarFocus.slice(0, 2).join(' · ')}
                      </LtrText>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        onPlayTap();
                        setShowGrammarHint((prev) => !prev);
                      }}
                      className={`sm:hidden shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-bold whitespace-nowrap cursor-pointer ${
                        showGrammarHint
                          ? 'border-[var(--lk-accent)] bg-[var(--lk-accent-soft)] text-[var(--lk-accent)]'
                          : 'border-[var(--lk-border)] bg-[var(--lk-surface-alt)] text-[var(--lk-text)]'
                      }`}
                    >
                      {t.grammarHeading}
                    </button>
                  </>
                )}
              </div>

              {showGrammarHint && section.grammarFocus.length > 0 && (
                <div className="sm:hidden rounded-[var(--lk-radius-btn)] bg-[var(--lk-surface-alt)] px-3 py-2 text-xs text-[var(--lk-text)] space-y-1">
                  {section.grammarFocus.slice(0, 2).map((pattern) => (
                    <LtrText key={pattern} as="p" className="font-medium leading-snug">
                      • {pattern}
                    </LtrText>
                  ))}
                </div>
              )}
            </div>

            {/* Safe Scrollable Inner Stage (block scroll container + min-h-full center prevents top clipping) */}
            <div className="flex-1 min-h-0 overflow-y-auto px-0.5">
              <div className="flex min-h-full flex-col justify-center py-1">

            {/* Step 0: Vocabulary Flashcards (1 card at a time + side phonics) */}
            {step === 0 && (
              <VocabularyFlashcardDeck
                vocabulary={section.vocabulary}
                phonicsFocus={section.phonicsFocus}
                cycle={curriculum.cycle}
                arabicSupportLevel={profile.parentalSettings.arabicSupportLevel}
                autoReadAloud={profile.parentalSettings.autoReadAloud}
                onSpeak={onSpeak}
                t={t}
              />
            )}

            {/* Step 1: Open-Book 2-Page Spread (Mobile: Segmented Pane Toggle, Desktop: 2-Column Spread) */}
            {step === 1 && (
              <div className="space-y-3">
                {compQuestions.length > 0 && (
                  <div className="grid grid-cols-2 gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] p-1 lg:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        onPlayTap();
                        setStep1MobilePane('context');
                      }}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        step1MobilePane === 'context'
                          ? 'bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                          : 'text-[var(--lk-text)] hover:bg-[var(--lk-surface)]'
                      }`}
                    >
                      <Headphones className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>{stepContextShortLabel}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        onPlayTap();
                        setStep1MobilePane('check');
                      }}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                        step1MobilePane === 'check'
                          ? 'bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                          : 'text-[var(--lk-text)] hover:bg-[var(--lk-surface)]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {t.checkComprehensionHeading} ({safeCompIdx + 1}/{compQuestions.length})
                      </span>
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                  <div
                    className={`lk-surface-alt p-3.5 sm:p-5 space-y-3 ${
                      compQuestions.length > 0 ? 'lg:col-span-7' : 'lg:col-span-12'
                    } ${
                      compQuestions.length > 0 && step1MobilePane !== 'context'
                        ? 'hidden lg:block'
                        : 'block'
                    }`}
                  >
                    {hasBothListenAndRead && (
                      <div className="flex items-center gap-2 border-b border-[var(--lk-border)] pb-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            onPlayTap();
                            setContextMediaTab('listen');
                          }}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                            contextMediaTab === 'listen'
                              ? 'border-[var(--lk-accent)] bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                              : 'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)]'
                          }`}
                        >
                          <Headphones className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <LtrText>{section.listeningScript?.title ?? 'Listen'}</LtrText>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            onPlayTap();
                            setContextMediaTab('read');
                          }}
                          className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer ${
                            contextMediaTab === 'read'
                              ? 'border-[var(--lk-accent)] bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                              : 'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)]'
                          }`}
                        >
                          <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <LtrText>{section.readingText?.title ?? 'Read'}</LtrText>
                        </button>
                      </div>
                    )}

                    {section.listeningScript &&
                      (!hasBothListenAndRead || contextMediaTab === 'listen') && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--lk-text)]">
                              <Headphones className="h-4 w-4 shrink-0 text-[var(--lk-accent)]" aria-hidden="true" />
                              <LtrText>{section.listeningScript.title ?? 'Listen & Repeat'}</LtrText>
                            </h2>
                            <button
                              type="button"
                              onClick={() =>
                                onSpeak(
                                  section.listeningScript!.lines.map((l) => l.text).join(' ')
                                )
                              }
                              className="lk-btn-primary inline-flex min-h-[40px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{t.playDialogueBtn}</span>
                            </button>
                          </div>

                          <div className="divide-y divide-[var(--lk-border)] rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] lg:max-h-[290px] lg:overflow-y-auto">
                            {section.listeningScript.lines.map((line, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                              >
                                <LtrText className="text-sm leading-relaxed text-[var(--lk-text)]">
                                  {line.speaker ? (
                                    <strong className="text-[var(--lk-accent)]">{line.speaker}: </strong>
                                  ) : null}
                                  {line.text}
                                </LtrText>
                                <button
                                  type="button"
                                  onClick={() => onSpeak(line.text)}
                                  aria-label={`${t.listenBtn}: ${line.text}`}
                                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] text-[var(--lk-accent)] hover:bg-[var(--lk-accent-soft)] cursor-pointer"
                                >
                                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                    {section.readingText &&
                      (!hasBothListenAndRead || contextMediaTab === 'read') && (
                        <div className="space-y-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h2 className="flex items-center gap-2 text-sm font-bold text-[var(--lk-text)]">
                              <BookOpen className="h-4 w-4 shrink-0 text-[var(--lk-accent)]" aria-hidden="true" />
                              <LtrText>{section.readingText.title ?? 'Short Reading'}</LtrText>
                            </h2>
                            <button
                              type="button"
                              onClick={() => onSpeak(section.readingText!.text)}
                              className="lk-btn-primary inline-flex min-h-[40px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold whitespace-nowrap cursor-pointer"
                            >
                              <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span>{t.readAloudBtn}</span>
                            </button>
                          </div>
                          <LtrText
                            as="p"
                            className="lg:max-h-[290px] lg:overflow-y-auto rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] p-4 text-sm sm:text-base leading-relaxed text-[var(--lk-text)]"
                          >
                            {section.readingText.text}
                          </LtrText>
                        </div>
                      )}
                  </div>

                  {currentCompQ && (
                    <div
                      className={`lk-surface-alt flex-col justify-between p-3.5 sm:p-5 space-y-3 lg:col-span-5 ${
                        step1MobilePane === 'check' ? 'flex' : 'hidden lg:flex'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-[var(--lk-border)] pb-2">
                        <h2 className="text-sm font-extrabold leading-normal text-[var(--lk-text)]">
                          {t.checkComprehensionHeading}
                        </h2>
                        <span className="font-mono-tabular text-xs font-bold text-[var(--lk-accent)] whitespace-nowrap">
                          {safeCompIdx + 1} / {compQuestions.length}
                        </span>
                      </div>

                      <div className="space-y-3 flex-1">
                        <div className="space-y-1">
                          <LtrText as="p" className="text-sm sm:text-base font-bold leading-snug text-[var(--lk-text)]">
                            {currentCompQ.promptEn}
                          </LtrText>
                          {currentCompQ.promptAr && uiLanguage === 'ar' && (
                            <p className="text-xs leading-normal text-[var(--lk-muted)]">
                              {currentCompQ.promptAr}
                            </p>
                          )}
                        </div>

                        <div className="space-y-2">
                          {currentCompQ.options.map((opt, idx) => {
                            const chosen = compAnswers[currentCompQ.id];
                            const picked = chosen === idx;
                            const correctOpt = idx === currentCompQ.correctIndex;
                            let cls =
                              'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)] hover:border-[var(--lk-accent)]';
                            if (picked && correctOpt) {
                              cls = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                            } else if (picked && !correctOpt) {
                              cls = 'border-rose-400 bg-rose-50 text-rose-900';
                            }
                            return (
                              <button
                                key={opt}
                                type="button"
                                onClick={() =>
                                  handleSelectComprehension(
                                    currentCompQ.id,
                                    idx,
                                    currentCompQ.correctIndex
                                  )
                                }
                                className={`min-h-[44px] w-full rounded-[var(--lk-radius-btn)] border px-3.5 py-2.5 text-sm font-semibold text-start cursor-pointer ${cls}`}
                              >
                                <LtrText>{opt}</LtrText>
                              </button>
                            );
                          })}
                        </div>

                        {compAnswers[currentCompQ.id] !== undefined && (
                          <div
                            className={`flex items-start gap-2 text-xs font-semibold leading-normal ${
                              compAnswers[currentCompQ.id] === currentCompQ.correctIndex
                                ? 'text-emerald-700'
                                : 'text-rose-700'
                            }`}
                          >
                            {compAnswers[currentCompQ.id] === currentCompQ.correctIndex ? (
                              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                            ) : (
                              <XCircle className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                            )}
                            <span>
                              {compAnswers[currentCompQ.id] === currentCompQ.correctIndex ? (
                                <>
                                  {t.correctFeedback}{' '}
                                  <LtrText className="text-[var(--lk-muted)]">
                                    {currentCompQ.explanationEn}
                                  </LtrText>
                                </>
                              ) : (
                                t.tryAgainFeedback
                              )}
                            </span>
                          </div>
                        )}
                      </div>

                      {compQuestions.length > 1 && (
                        <div className="flex items-center justify-between gap-2 border-t border-[var(--lk-border)] pt-2.5">
                          <button
                            type="button"
                            disabled={safeCompIdx === 0}
                            onClick={() => setCompIdx(safeCompIdx - 1)}
                            className="min-h-[38px] rounded-lg border border-[var(--lk-border)] bg-[var(--lk-surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--lk-text)] whitespace-nowrap disabled:opacity-40 cursor-pointer"
                          >
                            {t.prevBtn}
                          </button>
                          <button
                            type="button"
                            disabled={safeCompIdx + 1 >= compQuestions.length}
                            onClick={() => setCompIdx(safeCompIdx + 1)}
                            className="min-h-[38px] rounded-lg border border-[var(--lk-border)] bg-[var(--lk-surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--lk-text)] whitespace-nowrap disabled:opacity-40 cursor-pointer"
                          >
                            {t.nextBtn}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Step 2: Sequential Guided Practice (1 Question Card at a time) */}
            {step === 2 && currentPractice && (
              <div className="lk-surface-alt mx-auto w-full max-w-2xl p-5 sm:p-7 space-y-5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-tabular text-xs font-extrabold text-[var(--lk-accent)]">
                    {safePracticeIdx + 1} / {practiceItems.length}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {practiceItems.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setPracticeIdx(idx)}
                        className={`h-2.5 rounded-full transition-all cursor-pointer ${
                          idx === safePracticeIdx
                            ? 'w-7 bg-[var(--lk-accent)]'
                            : practiceAnswers[item.id] === item.correctAnswer
                              ? 'w-2.5 bg-emerald-500'
                              : 'w-2.5 bg-[var(--lk-border)]'
                        }`}
                        aria-label={`${idx + 1}`}
                      />
                    ))}
                  </div>
                </div>

                <div className="space-y-1 text-center">
                  <LtrText as="p" className="text-lg sm:text-xl font-extrabold text-[var(--lk-text)]">
                    {currentPractice.promptEn}
                  </LtrText>
                  {currentPractice.promptAr && uiLanguage === 'ar' && (
                    <p className="text-sm text-[var(--lk-muted)]">{currentPractice.promptAr}</p>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  {currentPractice.options.map((opt) => {
                    const chosen = practiceAnswers[currentPractice.id];
                    const picked = chosen === opt;
                    const correctOpt = opt === currentPractice.correctAnswer;
                    let cls =
                      'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)] hover:border-[var(--lk-accent)]';
                    if (picked && correctOpt) {
                      cls = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                    } else if (picked && !correctOpt) {
                      cls = 'border-rose-400 bg-rose-50 text-rose-900';
                    }
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          handleSelectPractice(
                            currentPractice.id,
                            opt,
                            currentPractice.correctAnswer
                          )
                        }
                        className={`min-h-[54px] rounded-[var(--lk-radius-btn)] border px-4 py-3 text-base font-bold text-center cursor-pointer ${cls}`}
                      >
                        <LtrText>{opt}</LtrText>
                      </button>
                    );
                  })}
                </div>

                {practiceAnswers[currentPractice.id] !== undefined && (
                  <div
                    className={`flex items-center justify-center gap-2 text-sm font-bold ${
                      practiceAnswers[currentPractice.id] === currentPractice.correctAnswer
                        ? 'text-emerald-700'
                        : 'text-rose-700'
                    }`}
                  >
                    {practiceAnswers[currentPractice.id] === currentPractice.correctAnswer ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                    )}
                    <span>
                      {practiceAnswers[currentPractice.id] === currentPractice.correctAnswer
                        ? t.correctFeedback
                        : t.tryAgainFeedback}
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Step 3: Sequential Mini-Check -> Exit Ticket */}
            {step === 3 && (
              <div className="mx-auto w-full max-w-2xl space-y-4">
                {currentMiniItem ? (
                  <div className="lk-surface-alt p-5 sm:p-7 space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-sm font-extrabold text-[var(--lk-text)]">
                        <Award className="h-4 w-4 text-[var(--lk-accent)]" aria-hidden="true" />
                        <span>{t.assessmentHeading}</span>
                      </span>
                      <span className="font-mono-tabular text-xs font-extrabold text-[var(--lk-accent)]">
                        {safeMiniIdx + 1} / {miniCheckItems.length}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] p-4">
                      <div>
                        <p className="text-base font-extrabold text-[var(--lk-text)]">
                          {currentMiniItem.target.arabicHint}
                        </p>
                        {currentMiniItem.target.frenchHint && (
                          <p className="text-xs text-[var(--lk-muted)]">
                            {currentMiniItem.target.frenchHint}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => onSpeak(currentMiniItem.target.word)}
                        className="lk-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer"
                      >
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.listenBtn}</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {currentMiniItem.options.map((opt) => {
                        const chosen = miniCheckAnswers[currentMiniItem.id];
                        const picked = chosen === opt;
                        const correctOpt = opt === currentMiniItem.target.word;
                        let cls =
                          'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)] hover:border-[var(--lk-accent)]';
                        if (picked && correctOpt) {
                          cls = 'border-emerald-500 bg-emerald-50 text-emerald-900';
                        } else if (picked && !correctOpt) {
                          cls = 'border-rose-400 bg-rose-50 text-rose-900';
                        }
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              handleSelectMiniCheck(
                                currentMiniItem.id,
                                opt,
                                currentMiniItem.target.word
                              )
                            }
                            className={`min-h-[52px] rounded-[var(--lk-radius-btn)] border px-4 py-3 text-base font-bold text-center cursor-pointer ${cls}`}
                          >
                            <LtrText>{opt}</LtrText>
                          </button>
                        );
                      })}
                    </div>

                    {miniCheckAnswers[currentMiniItem.id] !== undefined && (
                      <div
                        className={`flex items-center justify-center gap-2 text-sm font-bold ${
                          miniCheckAnswers[currentMiniItem.id] === currentMiniItem.target.word
                            ? 'text-emerald-700'
                            : 'text-rose-700'
                        }`}
                      >
                        {miniCheckAnswers[currentMiniItem.id] === currentMiniItem.target.word ? (
                          <CheckCircle2 className="h-5 w-5 shrink-0" aria-hidden="true" />
                        ) : (
                          <XCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          {miniCheckAnswers[currentMiniItem.id] === currentMiniItem.target.word
                            ? t.correctFeedback
                            : t.tryAgainFeedback}
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="lk-surface-alt p-5 sm:p-6 space-y-4">
                    <h2 className="flex items-center gap-2 text-base font-extrabold text-[var(--lk-text)]">
                      <Sparkles className="h-5 w-5 text-[var(--lk-accent)]" aria-hidden="true" />
                      <span>{t.exitTicketTitle}</span>
                    </h2>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="space-y-1 text-xs font-semibold text-[var(--lk-text)]">
                        <span>{t.exitLearnedLabel}</span>
                        <input
                          type="text"
                          value={learnedNote}
                          onChange={(e) => setLearnedNote(e.target.value)}
                          className="w-full rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-3 py-2 text-sm text-[var(--lk-text)]"
                        />
                      </label>

                      <label className="space-y-1 text-xs font-semibold text-[var(--lk-text)]">
                        <span>{t.exitNeedHelpLabel}</span>
                        <input
                          type="text"
                          value={needHelpNote}
                          onChange={(e) => setNeedHelpNote(e.target.value)}
                          placeholder={section.vocabulary[0]?.word ?? ''}
                          className="w-full rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-3 py-2 text-sm text-[var(--lk-text)]"
                        />
                      </label>
                    </div>

                    <div className="space-y-1.5">
                      <span className="text-xs font-semibold text-[var(--lk-text)]">
                        {t.exitFeelingLabel}
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {(
                          [
                            { id: 'excited', label: t.feelingExcited, emoji: '🤩' },
                            { id: 'happy', label: t.feelingHappy, emoji: '😊' },
                            { id: 'unsure', label: t.feelingUnsure, emoji: '🤔' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => {
                              onPlayTap();
                              setFeeling(opt.id);
                            }}
                            className={`inline-flex items-center gap-2 rounded-[var(--lk-radius-btn)] border px-3.5 py-2 text-xs font-bold cursor-pointer ${
                              feeling === opt.id
                                ? 'border-[var(--lk-accent)] bg-[var(--lk-accent-soft)] text-[var(--lk-accent)]'
                                : 'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)]'
                            }`}
                          >
                            <span aria-hidden="true">{opt.emoji}</span>
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {sectionJustCompleted ? (
                      <div className="rounded-[var(--lk-radius-card)] border border-emerald-300 bg-emerald-50 p-4 space-y-3">
                        <div className="flex items-start gap-2.5 text-emerald-900">
                          <Smile className="h-5 w-5 shrink-0 text-emerald-700" aria-hidden="true" />
                          <p className="text-sm font-bold">{t.lessonCompletedBanner}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          {hasNextLesson && (
                            <button
                              type="button"
                              onClick={() => jumpToLessonPage(safeLessonIdx + 1)}
                              className="lk-btn-primary px-5 py-2 text-sm font-bold cursor-pointer"
                            >
                              {t.lessonNextPageBtn} →
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              onPlayTap();
                              setActiveTab('review');
                            }}
                            className="inline-flex min-h-[42px] items-center gap-2 rounded-[var(--lk-radius-btn)] border border-emerald-400 bg-white px-4 py-2 text-xs font-bold text-emerald-900 hover:bg-emerald-100 cursor-pointer"
                          >
                            <RotateCcw className="h-4 w-4" aria-hidden="true" />
                            <span>{t.reviewVocabBtn}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={handleCompleteCurrentSection}
                        className="lk-btn-primary inline-flex w-full items-center justify-center gap-2 px-6 py-3 text-sm font-extrabold cursor-pointer"
                      >
                        <Star className="h-4 w-4" aria-hidden="true" />
                        <span>{t.finishLessonBtn}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

              </div>
            </div>

            {/* Sequential Step Prev / Next Bar inside locked lesson card */}
            <div className="shrink-0 flex items-center justify-between gap-2.5 border-t border-[var(--lk-border)] pt-2.5">
              <button
                type="button"
                disabled={step === 0 && !hasPrevLesson}
                onClick={handleFooterPrev}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold text-[var(--lk-text)] hover:border-[var(--lk-accent)] whitespace-nowrap disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <ChevronLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
                <span>{t.prevBtn}</span>
              </button>

              <div className="flex items-center gap-1 sm:gap-1.5">
                {stepLabels.map((label, idx) => {
                  const sIdx = idx as LessonStep;
                  const active = step === sIdx;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => {
                        onPlayTap();
                        setStep(sIdx);
                      }}
                      title={label}
                      aria-label={label}
                      className={`flex h-8 min-w-[30px] items-center justify-center rounded-lg px-2 font-mono-tabular text-xs font-extrabold whitespace-nowrap transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                          : sIdx < step
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-[var(--lk-surface-alt)] text-[var(--lk-muted)] border border-[var(--lk-border)] hover:text-[var(--lk-text)]'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={step === 3 && safeMiniIdx + 1 >= totalStep3Pages && !hasNextLesson}
                onClick={handleFooterNext}
                className="lk-btn-primary inline-flex min-h-[44px] shrink-0 items-center gap-1.5 px-3.5 sm:px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
              >
                <span>
                  {step === 3 && safeMiniIdx + 1 >= totalStep3Pages && hasNextLesson
                    ? t.lessonNextPageBtn
                    : t.nextBtn}
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Collapsible Lesson Sidebar Drawer (Show/Hide on demand) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-slate-950/50 backdrop-blur-xs"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />

          <aside className="relative z-10 flex h-full w-80 max-w-[86vw] flex-col justify-between gap-4 overflow-y-auto border-e border-[var(--lk-border)] bg-[var(--lk-surface)] p-4 shadow-2xl">
            <div className="space-y-5">
              {/* Drawer Header */}
              <div className="flex items-center justify-between gap-2 border-b border-[var(--lk-border)] pb-3">
                <div className="text-sm font-extrabold text-[var(--lk-text)]">
                  {t.lessonsTabLabel} · <LtrText className="text-[var(--lk-accent)]">{curriculum.code}</LtrText>
                </div>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label={t.closeLabel}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--lk-border)] text-[var(--lk-muted)] hover:text-[var(--lk-text)] cursor-pointer"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              {/* Lessons vs Spaced Review Switcher */}
              <div className="grid grid-cols-2 gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] p-1">
                <button
                  type="button"
                  onClick={() => {
                    onPlayTap();
                    setActiveTab('lessons');
                    setDrawerOpen(false);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold cursor-pointer ${
                    activeTab === 'lessons'
                      ? 'bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                      : 'text-[var(--lk-text)]'
                  }`}
                >
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.lessonsTabLabel}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onPlayTap();
                    setActiveTab('review');
                    setDrawerOpen(false);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold cursor-pointer ${
                    activeTab === 'review'
                      ? 'bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                      : 'text-[var(--lk-text)]'
                  }`}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="font-mono-tabular">
                    {t.srsReviewTabLabel} ({dueCount})
                  </span>
                </button>
              </div>

              {/* 4 Lesson Step Tabs */}
              {activeTab === 'lessons' && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wide text-[var(--lk-muted)]">
                    {t.lessonBookPageLabel} {activeEntry.pageNumber}
                  </div>
                  <div className="space-y-1.5">
                    {stepLabels.map((label, idx) => {
                      const sIdx = idx as LessonStep;
                      const active = step === sIdx;
                      return (
                        <button
                          key={label}
                          type="button"
                          onClick={() => {
                            onPlayTap();
                            setStep(sIdx);
                            setDrawerOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-[var(--lk-radius-btn)] border px-3 py-2.5 text-start text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-[var(--lk-accent)] bg-[var(--lk-accent-soft)] text-[var(--lk-accent)]'
                              : 'border-[var(--lk-border)] bg-[var(--lk-surface-alt)] text-[var(--lk-text)] hover:border-[var(--lk-accent)]'
                          }`}
                        >
                          <span>{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Numbered Book Pages (1, 2, 3, ...) */}
              {activeTab === 'lessons' && (
                <div className="space-y-2 border-t border-[var(--lk-border)] pt-3">
                  <div className="flex items-center justify-between text-[11px] font-bold text-[var(--lk-muted)]">
                    <span>
                      {t.lessonBookPageLabel} ({bookLessons.length})
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={!hasPrevLesson}
                        onClick={() => {
                          jumpToLessonPage(safeLessonIdx - 1);
                          setDrawerOpen(false);
                        }}
                        title={t.lessonPrevPageBtn}
                        aria-label={t.lessonPrevPageBtn}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] text-[var(--lk-text)] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronLeft className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={!hasNextLesson}
                        onClick={() => {
                          jumpToLessonPage(safeLessonIdx + 1);
                          setDrawerOpen(false);
                        }}
                        title={t.lessonNextPageBtn}
                        aria-label={t.lessonNextPageBtn}
                        className="flex h-7 w-7 items-center justify-center rounded-md border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] text-[var(--lk-text)] disabled:opacity-35 cursor-pointer"
                      >
                        <ChevronRight className="h-3.5 w-3.5 rtl:rotate-180" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-5 gap-1.5">
                    {bookLessons.map((entry, idx) => {
                      const isCurrent = idx === safeLessonIdx;
                      const done = profile.stats.completedSectionIds.includes(entry.section.id);
                      return (
                        <button
                          key={entry.section.id}
                          type="button"
                          onClick={() => {
                            jumpToLessonPage(idx);
                            setDrawerOpen(false);
                          }}
                          title={`${t.lessonBookPageLabel} ${entry.pageNumber}: ${getSectionTitle(entry.section)}`}
                          className={`flex h-9 items-center justify-center gap-0.5 rounded-lg border font-mono-tabular text-xs font-extrabold transition-all cursor-pointer ${
                            isCurrent
                              ? 'border-[var(--lk-accent)] bg-[var(--lk-accent)] text-[var(--lk-accent-ink)] shadow-xs'
                              : done
                                ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:border-emerald-500'
                                : 'border-[var(--lk-border)] bg-[var(--lk-surface-alt)] text-[var(--lk-text)] hover:border-[var(--lk-accent)]'
                          }`}
                        >
                          <span>{entry.pageNumber}</span>
                          {done && !isCurrent && (
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                onPlayTap();
                setDrawerOpen(false);
                onExit();
              }}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-2 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-3 py-2 text-xs font-bold text-[var(--lk-text)] hover:border-[var(--lk-accent)] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
              <span>{t.backToHubBtn}</span>
            </button>
          </aside>
        </div>
      )}
    </div>
  );
}
