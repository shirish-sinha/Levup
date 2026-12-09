export function LoadingState({ message = 'Loading…' }: { message?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="levup-panel-enter flex min-h-[200px] flex-col items-center justify-center gap-3 p-6 text-center text-sm text-[var(--text-secondary)]"
    >
      <div
        aria-hidden="true"
        className="h-6 w-6 rounded-full border-2 border-[var(--border-subtle)] border-t-[var(--accent-primary)] animate-spin"
      />
      <p>{message}</p>
    </div>
  );
}
