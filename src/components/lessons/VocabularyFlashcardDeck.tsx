import { ChevronLeft, ChevronRight, Eye, Sparkles, Volume2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { TranslationDictionary } from '../../i18n/translations';
import type { CycleId, PhonicsFocus, VocabularyItem } from '../../types/curriculum';
import type { ParentalSettings } from '../../types/learner';
import { LtrText } from '../common/LtrText';

interface VocabularyFlashcardDeckProps {
  vocabulary: VocabularyItem[];
  phonicsFocus?: PhonicsFocus;
  cycle: CycleId;
  arabicSupportLevel: ParentalSettings['arabicSupportLevel'];
  autoReadAloud: boolean;
  onSpeak: (text: string) => void;
  t: TranslationDictionary;
}

export function VocabularyFlashcardDeck({
  vocabulary,
  phonicsFocus,
  cycle,
  arabicSupportLevel,
  autoReadAloud,
  onSpeak,
  t,
}: VocabularyFlashcardDeckProps) {
  const [index, setIndex] = useState(0);
  const [hintRevealed, setHintRevealed] = useState(arabicSupportLevel === 'always');
  const [mobileView, setMobileView] = useState<'vocab' | 'phonics'>('vocab');

  const safeIndex = Math.min(index, Math.max(0, vocabulary.length - 1));
  const current = vocabulary[safeIndex];

  useEffect(() => {
    setIndex(0);
    setMobileView('vocab');
  }, [vocabulary]);

  useEffect(() => {
    setHintRevealed(arabicSupportLevel === 'always');
  }, [safeIndex, arabicSupportLevel, vocabulary]);

  useEffect(() => {
    if (autoReadAloud && current) {
      onSpeak(current.word);
    }
    // Only auto-speak when switching card index or deck
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [safeIndex, vocabulary]);

  if (!current) return null;

  const isPrimary = cycle === 'primary';
  const hasPhonics = Boolean(phonicsFocus);

  return (
    <div className="space-y-3">
      {/* Header strip: count + card progress dots */}
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--lk-muted)]">
        <span className="whitespace-nowrap leading-normal">
          {t.vocabularyHeading} ·{' '}
          <span className="font-mono-tabular font-bold text-[var(--lk-text)]">
            {safeIndex + 1} / {vocabulary.length}
          </span>
        </span>
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          {vocabulary.map((wordItem, idx) => (
            <button
              key={wordItem.id}
              type="button"
              onClick={() => {
                setMobileView('vocab');
                setIndex(idx);
              }}
              aria-label={`${wordItem.word} (${idx + 1})`}
              className={`h-2.5 rounded-full transition-all cursor-pointer ${
                idx === safeIndex
                  ? 'w-6 bg-[var(--lk-accent)]'
                  : 'w-2.5 bg-[var(--lk-border)] hover:bg-[var(--lk-muted)]'
              }`}
            />
          ))}
        </div>
      </div>

      {/* Mobile-only segmented toggle between Flashcard & Phonics so cards never stack off-screen */}
      {hasPhonics && (
        <div className="grid grid-cols-2 gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] p-1 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileView('vocab')}
            className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              mobileView === 'vocab'
                ? 'bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                : 'text-[var(--lk-text)] hover:bg-[var(--lk-surface)]'
            }`}
          >
            {t.vocabularyHeading}
          </button>
          <button
            type="button"
            onClick={() => setMobileView('phonics')}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              mobileView === 'phonics'
                ? 'bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                : 'text-[var(--lk-text)] hover:bg-[var(--lk-surface)]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{t.phonicsHeading}</span>
          </button>
        </div>
      )}

      <div className={`grid grid-cols-1 gap-3 ${hasPhonics ? 'lg:grid-cols-12' : ''}`}>
        {/* Primary Vocabulary Card */}
        <div
          className={`lk-surface-alt p-4 sm:p-6 flex flex-col items-center justify-between text-center gap-4 ${
            hasPhonics ? 'lg:col-span-8' : ''
          } ${hasPhonics && mobileView !== 'vocab' ? 'hidden lg:flex' : 'flex'}`}
        >
          <div className="flex flex-col items-center gap-2.5">
            {isPrimary && current.visualEmoji && (
              <div className="text-4xl sm:text-5xl leading-none select-none" aria-hidden="true">
                {current.visualEmoji}
              </div>
            )}

            <div className="space-y-1">
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <LtrText className="text-2xl sm:text-4xl font-extrabold text-[var(--lk-text)]">
                  {current.word}
                </LtrText>
                {current.phonetic && (
                  <LtrText className="font-mono-tabular text-sm text-[var(--lk-muted)]">
                    {current.phonetic}
                  </LtrText>
                )}
              </div>
              <div className="text-xs font-medium text-[var(--lk-muted)]">
                <LtrText>{current.partOfSpeech}</LtrText>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => onSpeak(current.word)}
                className="lk-btn-primary inline-flex min-h-[44px] items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                <Volume2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{t.listenBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => onSpeak(current.exampleSentence)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-4 py-2 text-xs sm:text-sm font-bold text-[var(--lk-text)] hover:bg-[var(--lk-accent-soft)] whitespace-nowrap cursor-pointer"
              >
                <Volume2 className="h-4 w-4 shrink-0 text-[var(--lk-accent)]" aria-hidden="true" />
                <span>{t.hearSentenceBtn}</span>
              </button>
            </div>
          </div>

          <div className="w-full max-w-xl rounded-[var(--lk-radius-btn)] bg-[var(--lk-surface)] px-4 py-3.5 space-y-2 border border-[var(--lk-border)]">
            <LtrText as="p" className="text-sm sm:text-base font-medium leading-relaxed text-[var(--lk-text)]">
              {current.exampleSentence}
            </LtrText>

            {hintRevealed ? (
              <div className="text-sm leading-relaxed text-[var(--lk-muted)] pt-2 border-t border-[var(--lk-border)]">
                <span>{current.arabicHint}</span>
                {current.frenchHint ? <span> · {current.frenchHint}</span> : null}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setHintRevealed(true)}
                className="inline-flex min-h-[36px] items-center gap-1.5 text-xs font-semibold text-[var(--lk-accent)] hover:underline cursor-pointer pt-1"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{t.srsRevealBtn}</span>
              </button>
            )}
          </div>

          <div className="flex w-full max-w-xl items-center justify-between gap-3">
            <button
              type="button"
              disabled={safeIndex === 0}
              onClick={() => setIndex((prev) => Math.max(0, prev - 1))}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-4 py-2 text-xs sm:text-sm font-bold text-[var(--lk-text)] whitespace-nowrap disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <ChevronLeft className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
              <span>{t.prevBtn}</span>
            </button>

            <button
              type="button"
              disabled={safeIndex >= vocabulary.length - 1}
              onClick={() => setIndex((prev) => Math.min(vocabulary.length - 1, prev + 1))}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-4 py-2 text-xs sm:text-sm font-bold text-[var(--lk-text)] whitespace-nowrap disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
            >
              <span>{t.nextBtn}</span>
              <ChevronRight className="h-4 w-4 shrink-0 rtl:rotate-180" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Phonics Focus Card */}
        {phonicsFocus && (
          <div
            className={`flex-col justify-center lg:col-span-4 ${
              mobileView === 'phonics' ? 'flex' : 'hidden lg:flex'
            }`}
          >
            <div className="lk-surface-alt p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-[var(--lk-border)] pb-2.5">
                <h4 className="flex items-center gap-2 text-sm font-extrabold text-[var(--lk-text)] leading-normal">
                  <Sparkles className="h-4 w-4 shrink-0 text-[var(--lk-accent)]" aria-hidden="true" />
                  <span>{t.phonicsHeading}</span>
                </h4>
                <button
                  type="button"
                  onClick={() => onSpeak(phonicsFocus.examples.join(', '))}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[var(--lk-surface)] border border-[var(--lk-border)] px-3 py-1 text-xs font-bold text-[var(--lk-accent)] hover:bg-[var(--lk-accent-soft)] whitespace-nowrap cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{t.listenBtn}</span>
                </button>
              </div>
              <LtrText as="p" className="text-sm font-bold text-[var(--lk-accent)]">
                {phonicsFocus.targetSounds.join(' · ')}
              </LtrText>
              <LtrText as="p" className="text-sm leading-relaxed text-[var(--lk-text)]">
                {phonicsFocus.examples.join(' · ')}
              </LtrText>
              {phonicsFocus.note && (
                <LtrText as="p" className="text-xs leading-relaxed text-[var(--lk-muted)] border-t border-[var(--lk-border)] pt-2">
                  {phonicsFocus.note}
                </LtrText>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
