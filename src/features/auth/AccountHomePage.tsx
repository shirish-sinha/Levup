import { useQuery } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { AppShell } from '@/app/layouts/AppShell';
import { fetchOwnProfile } from '@/features/auth/authService';
import { useAuth } from '@/features/auth/useAuth';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { LoadingState } from '@/shared/components/LoadingState';
import { StatusBanner } from '@/shared/components/StatusBanner';

export function AccountHomePage() {
  const { user } = useAuth();

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => fetchOwnProfile(user!.id),
    enabled: Boolean(user?.id),
  });

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
            {profileQuery.data?.display_name
              ? `Welcome, ${profileQuery.data.display_name}`
              : 'Welcome to Levup'}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Your workspace foundation is ready. Productivity modules will be added in upcoming
            milestones.
          </p>
        </div>

        {profileQuery.isLoading ? <LoadingState message="Loading your profile…" /> : null}

        {profileQuery.isError ? (
          <StatusBanner tone="error" title="Could not load profile">
            {profileQuery.error instanceof Error
              ? profileQuery.error.message
              : 'An unexpected error occurred.'}
          </StatusBanner>
        ) : null}

        {profileQuery.data ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <h2 className="text-base font-semibold text-[var(--text-main)]">Account</h2>
              <dl className="mt-3 flex flex-col gap-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--text-secondary)]">Display name</dt>
                  <dd className="font-medium text-[var(--text-main)]">
                    {profileQuery.data.display_name || 'Not set'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--text-secondary)]">Email</dt>
                  <dd className="font-medium text-[var(--text-main)]">{user?.email}</dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--text-secondary)]">Timezone</dt>
                  <dd className="font-medium text-[var(--text-main)]">
                    {profileQuery.data.timezone}
                  </dd>
                </div>
              </dl>
            </Card>

            <Card elevated>
              <h2 className="text-base font-semibold text-[var(--text-main)]">
                Comfort &amp; Preferences
              </h2>
              <p className="mt-2 text-sm text-[var(--text-secondary)]">
                Adjust your display name, theme, and reduced-motion preferences at any time.
              </p>
              <div className="mt-4">
                <Button asChild variant="secondary">
                  <Link to="/app/settings">Open settings</Link>
                </Button>
              </div>
            </Card>
          </div>
        ) : null}
      </div>
    </AppShell>
  );
}
