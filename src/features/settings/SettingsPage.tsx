import * as LabelPrimitive from '@radix-ui/react-label';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState, type FormEvent } from 'react';
import { AppShell } from '@/app/layouts/AppShell';
import { useTheme } from '@/app/providers/useTheme';
import {
  fetchOwnProfile,
  fetchOwnSettings,
  updateOwnProfile,
  updateOwnSettings,
} from '@/features/auth/authService';
import { useAuth } from '@/features/auth/useAuth';
import { profileUpdateSchema } from '@/features/auth/validation';
import { Button } from '@/shared/components/Button';
import { Card } from '@/shared/components/Card';
import { Input } from '@/shared/components/Input';
import { LoadingState } from '@/shared/components/LoadingState';
import { StatusBanner } from '@/shared/components/StatusBanner';

export function SettingsPage() {
  const { user } = useAuth();
  const { theme, setTheme, reducedMotion, setReducedMotion } = useTheme();
  const queryClient = useQueryClient();

  const profileQuery = useQuery({
    queryKey: ['profile', user?.id],
    queryFn: () => fetchOwnProfile(user!.id),
    enabled: Boolean(user?.id),
  });

  const settingsQuery = useQuery({
    queryKey: ['user_settings', user?.id],
    queryFn: () => fetchOwnSettings(user!.id),
    enabled: Boolean(user?.id),
  });

  const [draftDisplayName, setDraftDisplayName] = useState<string | null>(null);
  const [draftTimezone, setDraftTimezone] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<{ display_name?: string; timezone?: string }>({});
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const displayName = draftDisplayName ?? profileQuery.data?.display_name ?? '';
  const timezone = draftTimezone ?? profileQuery.data?.timezone ?? 'UTC';

  useEffect(() => {
    if (settingsQuery.data) {
      setTheme(settingsQuery.data.theme);
      setReducedMotion(settingsQuery.data.reduced_motion);
    }
  }, [settingsQuery.data, setTheme, setReducedMotion]);

  const profileMutation = useMutation({
    mutationFn: (input: { display_name: string; timezone: string }) =>
      updateOwnProfile(user!.id, input),
    onSuccess: (updated) => {
      queryClient.setQueryData(['profile', user?.id], updated);
      setSaveMessage('Profile updated.');
      setSaveError(null);
    },
    onError: (err) => {
      setSaveError(err instanceof Error ? err.message : 'Unable to save profile.');
      setSaveMessage(null);
    },
  });

  const settingsMutation = useMutation({
    mutationFn: (patch: { theme?: 'dark' | 'light'; reduced_motion?: boolean }) =>
      updateOwnSettings(user!.id, patch),
    onSuccess: (updated) => {
      queryClient.setQueryData(['user_settings', user?.id], updated);
      setSaveError(null);
    },
    onError: (err) => {
      setSaveError(err instanceof Error ? err.message : 'Unable to save appearance settings.');
    },
  });

  function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setSaveMessage(null);
    setSaveError(null);

    const parsed = profileUpdateSchema.safeParse({
      display_name: displayName,
      timezone,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        display_name: flat.display_name?.[0],
        timezone: flat.timezone?.[0],
      });
      return;
    }

    profileMutation.mutate(parsed.data);
  }

  function handleThemeSwitch(checked: boolean) {
    const nextTheme = checked ? 'light' : 'dark';
    setTheme(nextTheme);
    if (user?.id) {
      settingsMutation.mutate({ theme: nextTheme });
    }
  }

  function handleReducedMotionSwitch(checked: boolean) {
    setReducedMotion(checked);
    if (user?.id) {
      settingsMutation.mutate({ reduced_motion: checked });
    }
  }

  return (
    <AppShell>
      <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-main)]">
            Settings
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Manage your profile and sensory preferences.
          </p>
        </div>

        {profileQuery.isLoading ? <LoadingState message="Loading settings…" /> : null}

        {profileQuery.isError ? (
          <StatusBanner tone="error" title="Could not load profile">
            {profileQuery.error instanceof Error
              ? profileQuery.error.message
              : 'Unable to fetch profile.'}
          </StatusBanner>
        ) : null}

        <div className="grid gap-6 md:grid-cols-2">
          <Card>
            <h2 className="text-base font-semibold text-[var(--text-main)]">Profile</h2>
            <form onSubmit={handleProfileSubmit} noValidate className="mt-4 flex flex-col gap-4">
              {saveMessage ? <StatusBanner tone="success">{saveMessage}</StatusBanner> : null}
              {saveError ? <StatusBanner tone="error">{saveError}</StatusBanner> : null}

              <Input
                label="Display name"
                name="display_name"
                value={displayName}
                onChange={(e) => setDraftDisplayName(e.target.value)}
                error={fieldErrors.display_name}
                required
              />

              <Input
                label="Timezone"
                name="timezone"
                value={timezone}
                onChange={(e) => setDraftTimezone(e.target.value)}
                error={fieldErrors.timezone}
                hint="IANA timezone (for example, UTC or America/New_York)."
                required
              />

              <Button type="submit" disabled={profileMutation.isPending}>
                {profileMutation.isPending ? 'Saving…' : 'Save profile'}
              </Button>
            </form>
          </Card>

          <Card>
            <h2 className="text-base font-semibold text-[var(--text-main)]">
              Appearance &amp; Motion
            </h2>
            <div className="mt-4 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <LabelPrimitive.Root
                    htmlFor="light-theme-switch"
                    className="text-sm font-medium text-[var(--text-main)]"
                  >
                    Light theme
                  </LabelPrimitive.Root>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Default is calm dark purple. Switch on for soft cream light mode.
                  </p>
                </div>
                <SwitchPrimitive.Root
                  id="light-theme-switch"
                  checked={theme === 'light'}
                  onCheckedChange={handleThemeSwitch}
                  className="relative h-6 w-11 shrink-0 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] data-[state=checked]:bg-[var(--accent-primary)]"
                >
                  <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-[var(--text-main)] transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-[var(--accent-primary-fg)]" />
                </SwitchPrimitive.Root>
              </div>

              <div className="flex items-center justify-between gap-4 border-t border-[var(--border-subtle)] pt-4">
                <div>
                  <LabelPrimitive.Root
                    htmlFor="reduced-motion-switch"
                    className="text-sm font-medium text-[var(--text-main)]"
                  >
                    Reduce motion
                  </LabelPrimitive.Root>
                  <p className="text-xs text-[var(--text-secondary)]">
                    Minimise animations and transitions across the app.
                  </p>
                </div>
                <SwitchPrimitive.Root
                  id="reduced-motion-switch"
                  checked={reducedMotion}
                  onCheckedChange={handleReducedMotionSwitch}
                  className="relative h-6 w-11 shrink-0 cursor-pointer rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] data-[state=checked]:bg-[var(--accent-primary)]"
                >
                  <SwitchPrimitive.Thumb className="block h-5 w-5 translate-x-0.5 rounded-full bg-[var(--text-main)] transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-[var(--accent-primary-fg)]" />
                </SwitchPrimitive.Root>
              </div>
            </div>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
