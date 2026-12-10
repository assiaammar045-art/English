import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  Gamepad2,
  MessageCircle,
  Palette,
  Play,
  RotateCcw,
  Volume2,
} from 'lucide-react';
import { CYCLES, getLevelMeta } from '../../constants/levels';
import { LEARNING_MODULES } from '../../constants/modules';
import type { TranslationDictionary } from '../../i18n/translations';
import type { CycleId, LevelId, UiLanguage } from '../../types/curriculum';
import { LearnerAvatar } from '../common/LearnerAvatar';
import { LtrText } from '../common/LtrText';
import { ResilientImage } from '../common/ResilientImage';

interface LearningHomeHubProps {
  cycle: CycleId;
  levelId: LevelId;
  learnerName: string;
  avatarImage?: string;
  avatarEmoji: string;
  sequencesCount: number;
  sampleWord: string;
  sampleSentence: string;
  uiLanguage: UiLanguage;
  t: TranslationDictionary;
  onSpeak: (text: string) => void;
  onOpenLessons: (tab: 'lessons' | 'review') => void;
  onOpenGames: () => void;
  onOpenDraw: () => void;
  onOpenConversation: () => void;
  onOpenProgress: () => void;
}

interface HubCardStyle {
  gradient: string;
  border: string;
  iconBg: string;
  ctaText: string;
}

const CARD_PALETTES: Record<
  'lessons' | 'review' | 'games' | 'draw' | 'conversation' | 'progress',
  HubCardStyle
> = {
  lessons: {
    gradient: 'bg-gradient-to-br from-sky-50 via-white to-blue-50/90',
    border: 'border-sky-200 hover:border-sky-400',
    iconBg: 'bg-sky-500 text-white shadow-sm',
    ctaText: 'text-sky-700',
  },
  review: {
    gradient: 'bg-gradient-to-br from-indigo-50 via-white to-cyan-50/90',
    border: 'border-indigo-200 hover:border-indigo-400',
    iconBg: 'bg-indigo-600 text-white shadow-sm',
    ctaText: 'text-indigo-700',
  },
  games: {
    gradient: 'bg-gradient-to-br from-amber-50 via-white to-orange-50/90',
    border: 'border-amber-200 hover:border-amber-400',
    iconBg: 'bg-amber-500 text-white shadow-sm',
    ctaText: 'text-amber-700',
  },
  draw: {
    gradient: 'bg-gradient-to-br from-rose-50 via-white to-pink-50/90',
    border: 'border-rose-200 hover:border-rose-400',
    iconBg: 'bg-rose-500 text-white shadow-sm',
    ctaText: 'text-rose-700',
  },
  conversation: {
    gradient: 'bg-gradient-to-br from-emerald-50 via-white to-teal-50/90',
    border: 'border-emerald-200 hover:border-emerald-400',
    iconBg: 'bg-emerald-500 text-white shadow-sm',
    ctaText: 'text-emerald-700',
  },
  progress: {
    gradient: 'bg-gradient-to-br from-violet-50 via-white to-purple-50/90',
    border: 'border-violet-200 hover:border-violet-400',
    iconBg: 'bg-violet-600 text-white shadow-sm',
    ctaText: 'text-violet-700',
  },
};

export function LearningHomeHub({
  cycle,
  levelId,
  learnerName,
  avatarImage,
  avatarEmoji,
  sequencesCount,
  sampleWord,
  sampleSentence,
  uiLanguage,
  t,
  onSpeak,
  onOpenLessons,
  onOpenGames,
  onOpenDraw,
  onOpenConversation,
  onOpenProgress,
}: LearningHomeHubProps) {
  const levelMeta = getLevelMeta(levelId);
  const cycleMeta = CYCLES[cycle];
  const isPrimary = cycle === 'primary';
  const imageSrc =
    isPrimary && cycleMeta.mascotImagePath ? cycleMeta.mascotImagePath : cycleMeta.imagePath;

  const levelName =
    uiLanguage === 'ar'
      ? levelMeta.yearLabelAr
      : uiLanguage === 'fr'
        ? levelMeta.yearLabelFr
        : levelMeta.yearLabelEn;

  const cleanName = learnerName.trim();
  const spokenGreeting = cleanName
    ? `Hello ${cleanName}! ${sampleWord}. ${sampleSentence}`
    : `${sampleWord}. ${sampleSentence}`;

  const getModuleMeta = (id: 'lessons' | 'games' | 'draw' | 'conversation' | 'progress') =>
    LEARNING_MODULES.find((m) => m.id === id)!;

  const getTitle = (id: 'lessons' | 'games' | 'draw' | 'conversation' | 'progress') => {
    const mod = getModuleMeta(id);
    return uiLanguage === 'ar' ? mod.titleAr : uiLanguage === 'fr' ? mod.titleFr : mod.titleEn;
  };

  const getSummary = (id: 'lessons' | 'games' | 'draw' | 'conversation' | 'progress') =>
    getModuleMeta(id).adaptedSummaryByCycle[cycle][uiLanguage];

  const cards = [
    {
      id: 'lessons' as const,
      title: getTitle('lessons'),
      summary: getSummary('lessons'),
      icon: BookOpen,
      cta: t.startLessonBtn,
      onClick: () => onOpenLessons('lessons'),
    },
    {
      id: 'games' as const,
      title: getTitle('games'),
      summary: getSummary('games'),
      icon: Gamepad2,
      cta: t.playGamesBtn,
      onClick: onOpenGames,
    },
    {
      id: 'draw' as const,
      title: getTitle('draw'),
      summary: getSummary('draw'),
      icon: Palette,
      cta: t.drawBtn,
      onClick: onOpenDraw,
    },
    {
      id: 'conversation' as const,
      title: getTitle('conversation'),
      summary: getSummary('conversation'),
      icon: MessageCircle,
      cta: t.chatBtn,
      onClick: onOpenConversation,
    },
    {
      id: 'review' as const,
      title: t.srsReviewTabLabel,
      summary: t.homeReviewSummary,
      icon: RotateCcw,
      cta: t.reviewVocabBtn,
      onClick: () => onOpenLessons('review'),
    },
    {
      id: 'progress' as const,
      title: getTitle('progress'),
      summary: getSummary('progress'),
      icon: BarChart3,
      cta: t.progressBtn,
      onClick: onOpenProgress,
    },
  ];

  return (
    <section className="mx-auto max-w-6xl space-y-5 px-4 py-5 sm:px-6 sm:py-6">
      {/* Compact Welcome & Audio Companion Strip (Zero Marketing Clutter) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lk-card flex flex-col justify-between gap-4 bg-gradient-to-br from-[var(--lk-surface)] to-[var(--lk-surface-alt)] p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <LearnerAvatar
                avatarImage={avatarImage}
                avatarEmoji={avatarEmoji}
                alt={cleanName || t.accountUnnamedLearner}
                className="h-13 w-13 rounded-2xl shadow-xs"
                emojiClassName="text-3xl"
              />
              <div className="min-w-0">
                <h1 className="truncate text-xl font-extrabold text-[var(--lk-text)] sm:text-2xl">
                  {cleanName ? `${t.accountHelloPrefix} ${cleanName}!` : t.sidebarHomeLabel}
                </h1>
                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-[var(--lk-muted)]">
                  <LtrText className="font-mono-tabular font-extrabold text-[var(--lk-accent)] uppercase">
                    {levelMeta.code}
                  </LtrText>
                  <span aria-hidden="true">·</span>
                  <span>{levelName}</span>
                  <span aria-hidden="true">·</span>
                  <LtrText className="font-mono-tabular">{levelMeta.cefr}</LtrText>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular">
                    {sequencesCount} {t.sequencesCountLabel}
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--lk-border)] pt-3.5">
            <p className="text-xs font-semibold text-[var(--lk-muted)]">{t.homeQuickStartHint}</p>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenLessons('lessons')}
                className="lk-btn-primary inline-flex items-center gap-2 px-4 py-2 text-sm font-bold cursor-pointer"
              >
                <Play className="h-4 w-4" aria-hidden="true" />
                <span>{t.startLessonBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenLessons('review')}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-3.5 py-2 text-xs font-bold text-[var(--lk-text)] hover:border-[var(--lk-accent)] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5 text-[var(--lk-accent)]" aria-hidden="true" />
                <span>{t.reviewVocabBtn}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Compact Mascot / Audio Starter Card */}
        <div className="lk-card flex items-center gap-4 p-4 lg:col-span-5">
          <div className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] sm:h-28 sm:w-28">
            <ResilientImage
              src={imageSrc}
              alt={isPrimary ? 'Bibo mascot' : `${levelMeta.code} illustration`}
              fallbackTitle={levelMeta.code}
              className="h-full w-full object-cover"
            />
          </div>

          <div className="min-w-0 flex-1 space-y-2.5">
            <div>
              <LtrText as="div" className="truncate text-lg font-extrabold text-[var(--lk-text)]">
                {sampleWord}
              </LtrText>
              <LtrText as="p" className="line-clamp-2 text-xs text-[var(--lk-muted)]">
                {sampleSentence}
              </LtrText>
            </div>

            <button
              type="button"
              onClick={() => onSpeak(spokenGreeting)}
              className="lk-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold cursor-pointer"
            >
              <Volume2 className="h-4 w-4" aria-hidden="true" />
              <span>{t.listenBtn}</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6 Color-Coded Learning Modules Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cards.map((card) => {
          const Icon = card.icon;
          const palette = CARD_PALETTES[card.id];
          return (
            <button
              key={card.id}
              type="button"
              onClick={card.onClick}
              className={`group flex flex-col justify-between gap-4 rounded-[var(--lk-radius-card)] border p-5 text-start transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lk-accent)] ${palette.gradient} ${palette.border}`}
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <span
                    className={`flex h-12 w-12 items-center justify-center rounded-2xl transition-transform duration-150 group-hover:scale-105 ${palette.iconBg}`}
                  >
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </span>
                </div>

                <div>
                  <h2 className="text-lg font-extrabold text-[var(--lk-text)]">{card.title}</h2>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--lk-muted)] sm:text-sm">
                    {card.summary}
                  </p>
                </div>
              </div>

              <div className={`inline-flex items-center gap-1.5 text-xs font-extrabold ${palette.ctaText}`}>
                <span>{card.cta}</span>
                {uiLanguage === 'ar' ? (
                  <ArrowLeft className="h-3.5 w-3.5 transition-transform group-hover:-translate-x-0.5" aria-hidden="true" />
                ) : (
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                )}
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
