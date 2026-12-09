import { Sparkles, X } from 'lucide-react';
import { useEffect } from 'react';
import { useTheme } from '@/app/providers/useTheme';
import { useXpFeedbackStore } from './useXpFeedbackStore';

export function XpFeedbackBanner() {
  const { reducedMotion } = useTheme();
  const { xpToastAmount, levelUpTo, dismissXpToast, dismissLevelUp } = useXpFeedbackStore();

  useEffect(() => {
    if (xpToastAmount === null) return;
    const id = window.setTimeout(() => dismissXpToast(), 1800);
    return () => window.clearTimeout(id);
  }, [xpToastAmount, dismissXpToast]);

  useEffect(() => {
    if (levelUpTo === null) return;
    const id = window.setTimeout(() => dismissLevelUp(), 1500);
    return () => window.clearTimeout(id);
  }, [levelUpTo, dismissLevelUp]);

  if (xpToastAmount === null && levelUpTo === null) {
    return null;
  }

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 top-16 z-50 flex flex-col items-end gap-2 lg:top-4"
    >
      {xpToastAmount !== null ? (
        <div
          role="status"
          className={`pointer-events-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--highlight)] px-3.5 py-2 text-sm font-semibold text-[var(--highlight-fg)] shadow-[var(--shadow-card)] ${
            reducedMotion ? '' : 'levup-panel-enter'
          }`}
        >
          +{xpToastAmount} XP
        </div>
      ) : null}

      {levelUpTo !== null ? (
        <div
          role="status"
          className={`pointer-events-auto flex items-center gap-3 rounded-lg border border-[var(--highlight)] bg-[var(--bg-elevated)] px-4 py-3 text-sm text-[var(--text-main)] shadow-[var(--shadow-card)] ${
            reducedMotion ? '' : 'levup-panel-enter'
          }`}
        >
          <Sparkles className="h-4 w-4 shrink-0 text-[var(--highlight)]" aria-hidden="true" />
          <span>
            Reached <strong>Level {levelUpTo}</strong>
          </span>
          <button
            type="button"
            onClick={dismissLevelUp}
            aria-label="Skip level-up notice"
            className="rounded p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-interactive)] hover:text-[var(--text-main)]"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
