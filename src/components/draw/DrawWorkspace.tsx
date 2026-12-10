import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  Palette,
  PenTool,
  Sparkles,
  Star,
  Volume2,
  WifiOff,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { AVATAR_CATALOG } from '../../constants/rewards';
import type { TranslationDictionary } from '../../i18n/translations';
import { buildApiUrl } from '../../services/aiService';
import type { CreativeModeId } from '../../services/progressService';
import type { LevelCurriculum, UiLanguage } from '../../types/curriculum';
import type { LearnerProfile } from '../../types/learner';
import { LearnerAvatar } from '../common/LearnerAvatar';
import { LtrText } from '../common/LtrText';
import { DrawCanvasBoard, type DrawCanvasHandle } from './DrawCanvasBoard';
import {
  GUIDED_COLOR_CHALLENGES,
  PICTURE_DESCRIPTION_SCENES,
  checkTargetColorPresence,
} from './drawTemplates';

interface VisionAnalysisResult {
  identifiedWord: string;
  simpleSentence: string;
  encouragement: string;
  grammarTip?: string;
  arabicHint?: string;
  score?: number;
}

interface DrawWorkspaceProps {
  curriculum: LevelCurriculum;
  profile: LearnerProfile;
  uiLanguage: UiLanguage;
  isOnline: boolean;
  onSpeak: (text: string) => void;
  onPlayTap: () => void;
  onPlaySuccess: () => void;
  onRecordCreativeReward: (mode: CreativeModeId, xpEarned: number, starsEarned: number) => void;
  onExit: () => void;
  t: TranslationDictionary;
}

export function DrawWorkspace({
  curriculum,
  profile,
  uiLanguage,
  isOnline,
  onSpeak,
  onPlayTap,
  onPlaySuccess,
  onRecordCreativeReward,
  onExit,
  t,
}: DrawWorkspaceProps) {
  const isPrimary = curriculum.cycle === 'primary';
  const defaultMode: CreativeModeId = isPrimary ? 'guided_color' : 'describe_picture';

  const [mode, setMode] = useState<CreativeModeId>(defaultMode);
  const [challengeIdx, setChallengeIdx] = useState(0);
  const [sceneIdx, setSceneIdx] = useState(0);
  const [descriptionText, setDescriptionText] = useState('');

  const [analyzing, setAnalyzing] = useState(false);
  const [aiResult, setAiResult] = useState<VisionAnalysisResult | null>(null);
  const [localCheckState, setLocalCheckState] = useState<'idle' | 'passed' | 'retry'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rewardBanner, setRewardBanner] = useState<{ xp: number; stars: number } | null>(null);

  const canvasBoardRef = useRef<DrawCanvasHandle | null>(null);

  const levelScenes = useMemo(() => {
    const matching = PICTURE_DESCRIPTION_SCENES.filter((s) => s.cycles.includes(curriculum.cycle));
    return matching.length > 0 ? matching : PICTURE_DESCRIPTION_SCENES;
  }, [curriculum.cycle]);

  const activeChallenge = GUIDED_COLOR_CHALLENGES[challengeIdx % GUIDED_COLOR_CHALLENGES.length];
  const activeScene = levelScenes[sceneIdx % levelScenes.length];

  const equippedAvatar =
    AVATAR_CATALOG.find((a) => a.id === profile.stats.selectedAvatar) ?? AVATAR_CATALOG[0];

  const resetFeedback = () => {
    setAiResult(null);
    setLocalCheckState('idle');
    setErrorMsg(null);
    setRewardBanner(null);
  };

  const handleModeChange = (nextMode: CreativeModeId) => {
    onPlayTap();
    setMode(nextMode);
    resetFeedback();
  };

  const handleLocalGuidedCheck = () => {
    onPlayTap();
    setErrorMsg(null);
    const ctx = canvasBoardRef.current?.getContext();
    if (!ctx) return;

    const check = checkTargetColorPresence(ctx, activeChallenge.targetColorId);
    if (check.passed) {
      setLocalCheckState('passed');
      onPlaySuccess();
      const namePart = profile.nickname.trim() ? `, ${profile.nickname.trim()}` : '';
      onSpeak(`Well done${namePart}! The ${activeChallenge.word} is ${activeChallenge.targetColorId}!`);
      onRecordCreativeReward('guided_color', 15, 1);
      setRewardBanner({ xp: 15, stars: 1 });
    } else {
      setLocalCheckState('retry');
      onSpeak(activeChallenge.instructionEn);
    }
  };

  const handleAskVisionAi = async () => {
    if (!isOnline) {
      setErrorMsg(t.drawAiOfflineHint);
      return;
    }

    if (mode === 'describe_picture' && descriptionText.trim().length < 8) {
      setErrorMsg(t.drawWriteMoreHint);
      return;
    }

    const dataUrl = canvasBoardRef.current?.exportPngBase64() ?? '';
    if (!dataUrl) return;

    onPlayTap();
    setAnalyzing(true);
    setErrorMsg(null);
    setRewardBanner(null);

    try {
      const response = await fetch(buildApiUrl('/api/vision/analyze'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          levelId: curriculum.levelId,
          mode,
          imageBase64: dataUrl,
          mimeType: 'image/png',
          targetPrompt: mode === 'guided_color' ? activeChallenge.instructionEn : undefined,
          userDescription: mode === 'describe_picture' ? descriptionText.trim() : undefined,
          learnerName: profile.nickname,
          arabicSupportLevel: profile.parentalSettings.arabicSupportLevel,
        }),
      });

      const payload = (await response.json()) as VisionAnalysisResult & {
        error?: string;
        message?: string;
      };

      if (!response.ok) {
        if (response.status === 503 || payload.error === 'AI_UNAVAILABLE') {
          setErrorMsg(t.aiUnavailableError);
        } else if (response.status === 429) {
          setErrorMsg(t.aiQuotaError);
        } else {
          setErrorMsg(payload.message || t.aiGenericError);
        }
        return;
      }

      setAiResult(payload);
      onPlaySuccess();

      const xp = mode === 'describe_picture' ? 25 : 20;
      const stars = mode === 'describe_picture' ? 2 : 1;
      onRecordCreativeReward(mode, xp, stars);
      setRewardBanner({ xp, stars });

      if (profile.parentalSettings.autoReadAloud && payload.simpleSentence) {
        onSpeak(`${payload.identifiedWord}. ${payload.simpleSentence}`);
      }
    } catch {
      setErrorMsg(t.aiGenericError);
    } finally {
      setAnalyzing(false);
    }
  };

  const availableModes: Array<{ id: CreativeModeId; label: string }> = isPrimary
    ? [
        { id: 'guided_color', label: t.drawModeGuided },
        { id: 'free_draw', label: t.drawModeFree },
      ]
    : [
        { id: 'describe_picture', label: t.drawModeDescribe },
        { id: 'free_draw', label: t.drawModeFree },
      ];

  return (
    <section className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:px-6">
      {/* Studio Header */}
      <div className="lk-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onPlayTap();
              onExit();
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-3 py-1.5 text-xs font-semibold text-[var(--lk-text)] hover:bg-[var(--lk-accent-soft)] cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
            <span>{t.backToHubBtn}</span>
          </button>

          <div className="flex items-center gap-2.5">
            <LearnerAvatar
              avatarImage={profile.avatarImage}
              avatarEmoji={equippedAvatar.emoji}
              alt={profile.nickname || t.accountUnnamedLearner}
              className="h-10 w-10 rounded-xl"
              emojiClassName="text-xl"
            />
            <div>
              <h1 className="text-lg font-extrabold text-[var(--lk-text)] sm:text-xl">{t.drawTitle}</h1>
              <div className="text-xs text-[var(--lk-muted)]">
                <LtrText className="font-mono-tabular uppercase font-semibold text-[var(--lk-accent)]">
                  {curriculum.levelId}
                </LtrText>
                {' · '}
                <span>{t.drawSubtitle}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Live Stats */}
        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-[var(--lk-text)]">
          <div className="flex items-center gap-1.5">
            <Star className="h-4 w-4 text-amber-500" aria-hidden="true" />
            <span className="font-mono-tabular">{profile.stats.stars}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 text-[var(--lk-accent)]" aria-hidden="true" />
            <span className="font-mono-tabular">{profile.stats.xp} XP</span>
          </div>
        </div>
      </div>

      {/* Mode Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {availableModes.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => handleModeChange(m.id)}
              className={`inline-flex min-h-[42px] items-center gap-2 rounded-[var(--lk-radius-btn)] border px-4 py-2 text-sm font-bold cursor-pointer ${
                mode === m.id
                  ? 'border-[var(--lk-accent)] bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                  : 'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-text)] hover:bg-[var(--lk-surface-alt)]'
              }`}
            >
              {m.id === 'describe_picture' ? (
                <PenTool className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Palette className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{m.label}</span>
            </button>
          ))}
        </div>

        {/* Challenge / Scene selector */}
        {mode === 'guided_color' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {GUIDED_COLOR_CHALLENGES.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onPlayTap();
                  setChallengeIdx(idx);
                  resetFeedback();
                }}
                className={`min-h-[36px] rounded-[var(--lk-radius-btn)] border px-3 py-1 text-xs font-semibold capitalize cursor-pointer ${
                  idx === challengeIdx % GUIDED_COLOR_CHALLENGES.length
                    ? 'border-[var(--lk-accent)] bg-[var(--lk-accent-soft)] text-[var(--lk-accent)]'
                    : 'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-muted)] hover:text-[var(--lk-text)]'
                }`}
              >
                <LtrText>{item.word}</LtrText>
              </button>
            ))}
          </div>
        )}

        {mode === 'describe_picture' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {levelScenes.map((scene, idx) => (
              <button
                key={scene.id}
                type="button"
                onClick={() => {
                  onPlayTap();
                  setSceneIdx(idx);
                  setDescriptionText('');
                  resetFeedback();
                }}
                className={`min-h-[36px] rounded-[var(--lk-radius-btn)] border px-3 py-1 text-xs font-semibold cursor-pointer ${
                  idx === sceneIdx % levelScenes.length
                    ? 'border-[var(--lk-accent)] bg-[var(--lk-accent-soft)] text-[var(--lk-accent)]'
                    : 'border-[var(--lk-border)] bg-[var(--lk-surface)] text-[var(--lk-muted)] hover:text-[var(--lk-text)]'
                }`}
              >
                {uiLanguage === 'ar' ? scene.titleAr : uiLanguage === 'fr' ? scene.titleFr : scene.titleEn}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Reward Banner */}
      {rewardBanner && (
        <div
          role="status"
          className="lk-card flex flex-wrap items-center justify-between gap-3 border-emerald-500/40 bg-emerald-50/70 p-4 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          <div className="flex items-center gap-2 font-bold">
            <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span>
              {t.gameRewardBannerPrefix} +{rewardBanner.xp} XP · +{rewardBanner.stars} ★
            </span>
          </div>
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left/Main: HTML5 Canvas */}
        <div className="lk-card p-4 sm:p-5 space-y-4 lg:col-span-7">
          {mode === 'guided_color' && (
            <div className="lk-surface-alt flex flex-wrap items-center justify-between gap-3 p-3.5">
              <div className="space-y-1">
                <LtrText as="p" className="text-lg font-extrabold text-[var(--lk-text)]">
                  {activeChallenge.instructionEn}
                </LtrText>
                <p className="text-xs text-[var(--lk-muted)]">
                  {uiLanguage === 'ar'
                    ? activeChallenge.hintAr
                    : uiLanguage === 'fr'
                      ? activeChallenge.hintFr
                      : activeChallenge.instructionEn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onSpeak(activeChallenge.instructionEn)}
                className="lk-btn-primary inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>{t.listenBtn}</span>
              </button>
            </div>
          )}

          {mode === 'free_draw' && (
            <div className="lk-surface-alt flex flex-wrap items-center justify-between gap-3 p-3.5">
              <p className="text-sm font-semibold text-[var(--lk-text)]">{t.drawFreePrompt}</p>
            </div>
          )}

          {mode === 'describe_picture' && (
            <div className="lk-surface-alt space-y-2 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <LtrText className="text-base font-bold text-[var(--lk-text)]">
                  {activeScene.titleEn}
                </LtrText>
                <button
                  type="button"
                  onClick={() => onSpeak(activeScene.promptEn)}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface)] px-3 py-1 text-xs font-semibold text-[var(--lk-text)] cursor-pointer"
                >
                  <Volume2 className="h-3.5 w-3.5 text-[var(--lk-accent)]" aria-hidden="true" />
                  <span>{t.listenBtn}</span>
                </button>
              </div>
              <LtrText as="p" className="text-sm text-[var(--lk-text)]">
                {activeScene.promptEn}
              </LtrText>
              <p className="text-xs text-[var(--lk-muted)]">
                {uiLanguage === 'ar' ? activeScene.scaffoldAr : activeScene.scaffoldFr}
              </p>
            </div>
          )}

          <DrawCanvasBoard
            ref={canvasBoardRef}
            uiLanguage={uiLanguage}
            mode={mode}
            guidedChallengeId={activeChallenge.id}
            scenePromptId={activeScene.id}
            onSpeak={onSpeak}
            onPlayTap={onPlayTap}
            t={t}
          />
        </div>

        {/* Right: Actions, Description Form (for older levels), and AI Feedback Panel */}
        <div className="space-y-4 lg:col-span-5">
          {mode === 'describe_picture' && (
            <div className="lk-card p-5 space-y-3">
              <label htmlFor="picture-description-input" className="block text-sm font-bold text-[var(--lk-text)]">
                {t.drawWriteLabel}
              </label>

              {/* Helpful vocabulary chips */}
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-[var(--lk-muted)]">{t.vocabularyHeading}:</span>
                {activeScene.keyWords.map((kw) => (
                  <button
                    key={kw}
                    type="button"
                    onClick={() => onSpeak(kw)}
                    className="rounded-md border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-2 py-0.5 font-medium text-[var(--lk-text)] hover:border-[var(--lk-accent)] cursor-pointer"
                  >
                    <LtrText>{kw}</LtrText>
                  </button>
                ))}
              </div>

              <textarea
                id="picture-description-input"
                dir="ltr"
                rows={5}
                value={descriptionText}
                onChange={(e) => setDescriptionText(e.target.value)}
                placeholder="Example: In this picture, there is a clean desk with a blue book..."
                className="w-full rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] p-3 text-sm text-[var(--lk-text)] focus:border-[var(--lk-accent)] focus:outline-none"
              />
            </div>
          )}

          {/* Action Buttons Card */}
          <div className="lk-card p-5 space-y-3">
            {mode === 'guided_color' && (
              <div className="flex flex-col gap-2.5">
                <button
                  type="button"
                  onClick={handleLocalGuidedCheck}
                  className="lk-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-bold cursor-pointer"
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>{t.drawCheckColorsBtn}</span>
                </button>

                <button
                  type="button"
                  disabled={analyzing || !isOnline}
                  onClick={handleAskVisionAi}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-4 py-2.5 text-sm font-semibold text-[var(--lk-text)] hover:bg-[var(--lk-accent-soft)] disabled:opacity-50 cursor-pointer"
                >
                  {analyzing ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-4 w-4 text-[var(--lk-accent)]" aria-hidden="true" />
                  )}
                  <span>{analyzing ? t.drawAnalyzingBtn : t.drawAskBiboBtn}</span>
                </button>
              </div>
            )}

            {mode === 'free_draw' && (
              <button
                type="button"
                disabled={analyzing || !isOnline}
                onClick={handleAskVisionAi}
                className="lk-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-bold disabled:opacity-50 cursor-pointer"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{analyzing ? t.drawAnalyzingBtn : t.drawIdentifyAiBtn}</span>
              </button>
            )}

            {mode === 'describe_picture' && (
              <button
                type="button"
                disabled={analyzing || !isOnline}
                onClick={handleAskVisionAi}
                className="lk-btn-primary inline-flex w-full items-center justify-center gap-2 px-4 py-3 text-sm font-bold disabled:opacity-50 cursor-pointer"
              >
                {analyzing ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                )}
                <span>{analyzing ? t.drawAnalyzingBtn : t.drawFeedbackAiBtn}</span>
              </button>
            )}

            {!isOnline && (
              <div className="flex items-start gap-2 rounded-[var(--lk-radius-btn)] border border-amber-500/30 bg-amber-50/70 p-3 text-xs text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <WifiOff className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{t.drawAiOfflineHint}</span>
              </div>
            )}

            {localCheckState === 'passed' && (
              <div className="flex items-start gap-2 rounded-[var(--lk-radius-btn)] border border-emerald-500/40 bg-emerald-50/70 p-3 text-sm font-semibold text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  {t.correctFeedback}{' '}
                  <LtrText className="font-bold">
                    The {activeChallenge.word} is {activeChallenge.targetColorId}!
                  </LtrText>
                </span>
              </div>
            )}

            {localCheckState === 'retry' && (
              <div className="flex items-start gap-2 rounded-[var(--lk-radius-btn)] border border-amber-500/40 bg-amber-50/70 p-3 text-sm text-amber-900 dark:bg-amber-950/30 dark:text-amber-200">
                <AlertCircle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{t.drawTryColorHint}</span>
              </div>
            )}

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[var(--lk-radius-btn)] border border-rose-500/40 bg-rose-50/80 p-3 text-xs font-medium text-rose-900 dark:bg-rose-950/30 dark:text-rose-200"
              >
                <AlertCircle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{errorMsg}</span>
              </div>
            )}
          </div>

          {/* Structured AI Feedback Card */}
          {aiResult && (
            <div className="lk-card p-5 space-y-4">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-xs font-semibold text-[var(--lk-accent)]">
                    {t.drawAiResultTitle}
                  </div>
                  <h2 className="mt-1 text-xl font-extrabold text-[var(--lk-text)]">
                    <LtrText>{aiResult.identifiedWord}</LtrText>
                  </h2>
                </div>

                {typeof aiResult.score === 'number' && (
                  <span className="font-mono-tabular text-xs font-bold text-amber-600 dark:text-amber-400">
                    {aiResult.score}/5 ★
                  </span>
                )}
              </div>

              <div className="lk-surface-alt space-y-2 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--lk-muted)]">
                    {t.drawModelSentenceLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSpeak(aiResult.simpleSentence)}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--lk-accent)] hover:underline cursor-pointer"
                  >
                    <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{t.listenBtn}</span>
                  </button>
                </div>
                <LtrText as="p" className="text-sm font-bold text-[var(--lk-text)]">
                  {aiResult.simpleSentence}
                </LtrText>
              </div>

              <div className="space-y-2 text-sm">
                <LtrText as="p" className="font-medium text-emerald-700 dark:text-emerald-300">
                  {aiResult.encouragement}
                </LtrText>

                {aiResult.grammarTip && (
                  <LtrText as="p" className="text-xs leading-relaxed text-[var(--lk-text)]">
                    {aiResult.grammarTip}
                  </LtrText>
                )}

                {aiResult.arabicHint && (
                  <p className="text-xs text-[var(--lk-muted)]">{aiResult.arabicHint}</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
