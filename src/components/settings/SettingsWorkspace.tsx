import { ArrowLeft, Globe, Lock, ShieldCheck, Sliders, Volume2 } from 'lucide-react';
import type { TranslationDictionary } from '../../i18n/translations';
import { LEVELS } from '../../constants/levels';
import type { CycleId, LevelId, SpeechAccent, UiLanguage } from '../../types/curriculum';
import type { LearnerProfile, ParentalSettings } from '../../types/learner';
import { CycleTabs } from '../levels/CycleTabs';
import { LevelCard } from '../levels/LevelCard';

interface SettingsWorkspaceProps {
  profile: LearnerProfile;
  uiLanguage: UiLanguage;
  onSelectCycle: (cycle: CycleId) => void;
  onSelectLevel: (levelId: LevelId) => void;
  onChangeLanguage: (lang: UiLanguage) => void;
  onUpdateParentalSettings: (patch: Partial<ParentalSettings>) => void;
  onOpenParentGateModal: () => void;
  onPlayTap: () => void;
  onExit: () => void;
  t: TranslationDictionary;
}

export function SettingsWorkspace({
  profile,
  uiLanguage,
  onSelectCycle,
  onSelectLevel,
  onChangeLanguage,
  onUpdateParentalSettings,
  onOpenParentGateModal,
  onPlayTap,
  onExit,
  t,
}: SettingsWorkspaceProps) {
  const cycleLevels = LEVELS.filter((lvl) => lvl.cycle === profile.selectedCycle);

  return (
    <section className="mx-auto max-w-5xl space-y-6 px-4 py-6 sm:px-6">
      {/* Header */}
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
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--lk-accent-soft)] text-[var(--lk-accent)]">
              <Sliders className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-[var(--lk-text)] sm:text-xl">
                {t.settingsPageTitle}
              </h1>
              <p className="text-xs text-[var(--lk-muted)]">{t.settingsPageSubtitle}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Section 1: Cycle & Grade Level Selection (moved cleanly into Settings) */}
      <div className="lk-card p-5 sm:p-6 space-y-5">
        <div className="space-y-1">
          <h2 className="text-lg font-extrabold text-[var(--lk-text)]">
            {t.selectCycleHeading}
          </h2>
          <p className="text-xs text-[var(--lk-muted)]">{t.settingsLevelHint}</p>
        </div>

        <CycleTabs
          selectedCycle={profile.selectedCycle}
          onSelectCycle={(cycle) => {
            onPlayTap();
            onSelectCycle(cycle);
          }}
          t={t}
        />

        <div className="space-y-3 pt-1">
          <h3 className="text-sm font-bold text-[var(--lk-text)]">{t.selectLevelHeading}</h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cycleLevels.map((lvl) => (
              <LevelCard
                key={lvl.id}
                level={lvl}
                selected={lvl.id === profile.selectedLevel}
                cycle={profile.selectedCycle}
                uiLanguage={profile.uiLanguage}
                onSelect={(id) => {
                  onPlayTap();
                  onSelectLevel(id);
                }}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Section 2: Interface Language, Audio & AI Support Preferences */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="lk-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-[var(--lk-text)]">
            <Globe className="h-5 w-5 text-[var(--lk-accent)]" aria-hidden="true" />
            <span>{t.settingsLanguageVoiceTitle}</span>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--lk-muted)]">
              {t.settingsInterfaceLangLabel}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'ar', label: 'العربية' },
                  { id: 'fr', label: 'Français' },
                  { id: 'en', label: 'English' },
                ] as Array<{ id: UiLanguage; label: string }>
              ).map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => {
                    onPlayTap();
                    onChangeLanguage(lang.id);
                  }}
                  className={`min-h-[40px] rounded-[var(--lk-radius-btn)] border px-3 py-2 text-xs font-bold cursor-pointer ${
                    uiLanguage === lang.id
                      ? 'border-[var(--lk-accent)] bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                      : 'border-[var(--lk-border)] bg-[var(--lk-surface-alt)] text-[var(--lk-text)]'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-[var(--lk-muted)]">
              {t.settingAccentLabel}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(['en-GB', 'en-US'] as SpeechAccent[]).map((accent) => (
                <button
                  key={accent}
                  type="button"
                  onClick={() => {
                    onPlayTap();
                    onUpdateParentalSettings({ speechAccent: accent });
                  }}
                  className={`min-h-[40px] rounded-[var(--lk-radius-btn)] border px-3 py-2 text-xs font-bold cursor-pointer ${
                    profile.parentalSettings.speechAccent === accent
                      ? 'border-[var(--lk-accent)] bg-[var(--lk-accent)] text-[var(--lk-accent-ink)]'
                      : 'border-[var(--lk-border)] bg-[var(--lk-surface-alt)] text-[var(--lk-text)]'
                  }`}
                >
                  <span dir="ltr" className="ltr-isolate">
                    {accent === 'en-GB' ? 'British (en-GB)' : 'American (en-US)'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Audio & Parental Controls */}
        <div className="lk-card p-5 space-y-4">
          <div className="flex items-center gap-2 text-base font-bold text-[var(--lk-text)]">
            <Volume2 className="h-5 w-5 text-[var(--lk-accent)]" aria-hidden="true" />
            <span>{t.settingsLearningPrefsTitle}</span>
          </div>

          <label className="flex items-center justify-between gap-3 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-3.5 py-2.5 text-sm font-medium text-[var(--lk-text)] cursor-pointer">
            <span>{t.settingSoundLabel}</span>
            <input
              type="checkbox"
              checked={profile.parentalSettings.soundEffectsEnabled}
              onChange={(e) => onUpdateParentalSettings({ soundEffectsEnabled: e.target.checked })}
              className="h-5 w-5 accent-[var(--lk-accent)]"
            />
          </label>

          <label className="flex items-center justify-between gap-3 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-3.5 py-2.5 text-sm font-medium text-[var(--lk-text)] cursor-pointer">
            <span>{t.settingAutoSpeakLabel}</span>
            <input
              type="checkbox"
              checked={profile.parentalSettings.autoReadAloud}
              onChange={(e) => onUpdateParentalSettings({ autoReadAloud: e.target.checked })}
              className="h-5 w-5 accent-[var(--lk-accent)]"
            />
          </label>

          <div className="space-y-1.5">
            <label htmlFor="settings-arabic-support" className="block text-xs font-semibold text-[var(--lk-muted)]">
              {t.settingArabicSupportLabel}
            </label>
            <select
              id="settings-arabic-support"
              value={profile.parentalSettings.arabicSupportLevel}
              onChange={(e) =>
                onUpdateParentalSettings({
                  arabicSupportLevel: e.target.value as ParentalSettings['arabicSupportLevel'],
                })
              }
              className="w-full min-h-[40px] rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-3 py-2 text-xs font-semibold text-[var(--lk-text)]"
            >
              <option value="always">{t.arabicSupportOptions.always}</option>
              <option value="when_needed">{t.arabicSupportOptions.when_needed}</option>
              <option value="minimal">{t.arabicSupportOptions.minimal}</option>
            </select>
          </div>

          <div className="border-t border-[var(--lk-border)] pt-3">
            <button
              type="button"
              onClick={() => {
                onPlayTap();
                onOpenParentGateModal();
              }}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-[var(--lk-radius-btn)] border border-[var(--lk-border)] bg-[var(--lk-surface-alt)] px-4 py-2 text-xs font-bold text-[var(--lk-text)] hover:border-[var(--lk-accent)] cursor-pointer"
            >
              <Lock className="h-4 w-4 text-[var(--lk-accent)]" aria-hidden="true" />
              <ShieldCheck className="h-4 w-4 text-[var(--lk-accent)]" aria-hidden="true" />
              <span>{t.parentGateTitle}</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
