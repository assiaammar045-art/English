import { Volume2, VolumeX, WifiOff } from 'lucide-react';
import type { TranslationDictionary } from '../../i18n/translations';
import type { SpeechAccent, UiLanguage } from '../../types/curriculum';

interface WorkspaceToolbarProps {
  uiLanguage: UiLanguage;
  onChangeLanguage: (lang: UiLanguage) => void;
  speechAccent: SpeechAccent;
  onChangeAccent: (accent: SpeechAccent) => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  isOnline: boolean;
  t: TranslationDictionary;
}

const LANGUAGE_OPTIONS: Array<{ id: UiLanguage; label: string }> = [
  { id: 'ar', label: 'العربية' },
  { id: 'fr', label: 'Français' },
  { id: 'en', label: 'English' },
];

export function WorkspaceToolbar({
  uiLanguage,
  onChangeLanguage,
  speechAccent,
  onChangeAccent,
  soundEnabled,
  onToggleSound,
  isOnline,
  t,
}: WorkspaceToolbarProps) {
  return (
    <div className="border-b border-[var(--lk-border)] bg-[var(--lk-surface-alt)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div
          role="group"
          aria-label="Interface language"
          className="flex items-center gap-1 rounded-lg border border-[var(--lk-border)] bg-[var(--lk-surface)] p-1"
        >
          {LANGUAGE_OPTIONS.map((option) => {
            const active = uiLanguage === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onChangeLanguage(option.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[var(--lk-accent)] text-white'
                    : 'text-[var(--lk-muted)] hover:text-[var(--lk-text)]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            role="group"
            aria-label={t.accentLabel}
            className="flex items-center gap-1 rounded-lg border border-[var(--lk-border)] bg-[var(--lk-surface)] p-1"
          >
            {(['en-GB', 'en-US'] as SpeechAccent[]).map((accent) => {
              const active = speechAccent === accent;
              return (
                <button
                  key={accent}
                  type="button"
                  onClick={() => onChangeAccent(accent)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[var(--lk-accent)] text-white'
                      : 'text-[var(--lk-muted)] hover:text-[var(--lk-text)]'
                  }`}
                >
                  <span dir="ltr" className="ltr-isolate">
                    {accent === 'en-GB' ? 'UK en-GB' : 'US en-US'}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            className="flex items-center gap-2 rounded-lg border border-[var(--lk-border)] bg-[var(--lk-surface)] px-3 py-1.5 text-xs font-semibold text-[var(--lk-text)] hover:bg-[var(--lk-accent-soft)] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4 text-[var(--lk-accent)]" aria-hidden="true" />
            ) : (
              <VolumeX className="w-4 h-4 text-[var(--lk-muted)]" aria-hidden="true" />
            )}
            <span>{soundEnabled ? t.soundOn : t.soundOff}</span>
          </button>
        </div>
      </div>

      {!isOnline && (
        <div
          role="status"
          className="border-t border-amber-300 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-950 sm:px-6"
        >
          <div className="mx-auto flex max-w-6xl items-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>{t.offlineBanner}</span>
          </div>
        </div>
      )}
    </div>
  );
}
