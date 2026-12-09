import type { ReactNode } from 'react';
import { Card } from '@/shared/components/Card';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { ThemeToggle } from '@/shared/components/ThemeToggle';
import { useAuth } from '@/features/auth/useAuth';

export function AuthLayout({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
}) {
  const { isConfigured, configError } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-main)]">
      <header className="mx-auto flex w-full max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--highlight)] text-sm font-bold text-[var(--highlight-fg)]"
          >
            L
          </span>
          <span className="text-lg font-semibold tracking-tight">Levup</span>
        </div>
        <ThemeToggle />
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        <Card className="flex flex-col gap-5">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
              {title}
            </h1>
            <p className="text-sm text-[var(--text-secondary)]">{subtitle}</p>
          </div>

          {!isConfigured && configError ? (
            <StatusBanner tone="info" title="Supabase setup needed">
              {configError} Add your project URL and anon key to <code>.env.local</code> to enable
              sign-in.
            </StatusBanner>
          ) : null}

          {children}
        </Card>
      </main>
    </div>
  );
}
