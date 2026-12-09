import type { ReactNode } from 'react';

type BannerTone = 'info' | 'success' | 'error';

const TONE_CLASSES: Record<BannerTone, string> = {
  info: 'bg-[var(--status-info-bg)] text-[var(--status-info-text)] border-[var(--status-info-border)]',
  success:
    'bg-[var(--status-success-bg)] text-[var(--status-success-text)] border-[var(--status-success-border)]',
  error:
    'bg-[var(--status-error-bg)] text-[var(--status-error-text)] border-[var(--status-error-border)]',
};

export function StatusBanner({
  tone = 'info',
  title,
  children,
}: {
  tone?: BannerTone;
  title?: string;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === 'error' ? 'alert' : 'status'}
      className={`rounded-lg border px-4 py-3 text-sm ${TONE_CLASSES[tone]}`}
    >
      {title ? <p className="mb-1 font-semibold">{title}</p> : null}
      <div>{children}</div>
    </div>
  );
}
