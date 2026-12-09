import { CheckSquare, Dumbbell, FolderKanban, Home, LogOut, Settings, Timer } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/useAuth';
import { isFocusSessionActive, useFocusStore } from '@/features/focus/useFocusStore';
import { XpFeedbackBanner } from '@/features/progression/XpFeedbackBanner';
import { Button } from '@/shared/components/Button';
import { ThemeToggle } from '@/shared/components/ThemeToggle';
import { applyPwaUpdate } from '@/shared/utils/pwaUpdate';

const SIDEBAR_NAV_ITEMS = [
  { to: '/app', label: 'Dashboard', icon: Home, end: true },
  { to: '/app/tasks', label: 'Tasks', icon: CheckSquare, end: false },
  { to: '/app/projects', label: 'Projects', icon: FolderKanban, end: false },
  { to: '/app/focus', label: 'Focus', icon: Timer, end: false },
  { to: '/app/fitness', label: 'Fitness', icon: Dumbbell, end: false },
  { to: '/app/settings', label: 'Settings', icon: Settings, end: false },
];

const MOBILE_BOTTOM_NAV_ITEMS = SIDEBAR_NAV_ITEMS.filter((item) => item.to !== '/app/settings');

export function AppShell({ children }: { children: ReactNode }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const timerStatus = useFocusStore((s) => s.timer.status);
  const pwaUpdatePending = useFocusStore((s) => s.pwaUpdatePending);
  const showDeferredUpdateBanner = pwaUpdatePending && !isFocusSessionActive(timerStatus);

  async function handleSignOut() {
    await signOut();
    navigate('/login', { replace: true });
  }

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-main)] lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[var(--highlight)] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-[var(--highlight-fg)]"
      >
        Skip to main content
      </a>

      {/* Desktop Left Sidebar (>= 1024px) */}
      <aside
        aria-label="Desktop sidebar"
        className="hidden lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-60 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[var(--border-subtle)] lg:bg-[var(--bg-elevated)] lg:p-4"
      >
        <div className="flex flex-col gap-6">
          <NavLink to="/app" className="flex items-center gap-2.5 rounded-lg px-2 py-1">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--highlight)] text-sm font-bold text-[var(--highlight-fg)]"
            >
              L
            </span>
            <span className="text-lg font-semibold tracking-tight">Levup</span>
          </NavLink>

          <nav aria-label="Primary" className="flex flex-col gap-1">
            {SIDEBAR_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  `levup-nav-link flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium ${
                    isActive
                      ? 'bg-[var(--bg-interactive)] text-[var(--text-main)] ring-1 ring-[var(--highlight)]/60'
                      : 'text-[var(--text-secondary)] hover:translate-x-0.5 hover:bg-[var(--bg-interactive)] hover:text-[var(--text-main)]'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="flex flex-col gap-3 border-t border-[var(--border-subtle)] pt-4">
          {user?.email ? (
            <p className="truncate px-1 text-xs text-[var(--text-secondary)]" title={user.email}>
              {user.email}
            </p>
          ) : null}
          <ThemeToggle />
          <Button
            variant="secondary"
            onClick={handleSignOut}
            aria-label="Sign out"
            className="w-full justify-start"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Sign out</span>
          </Button>
        </div>
      </aside>

      {/* Mobile & Tablet Top Bar (< 1024px) */}
      <header className="border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] lg:hidden">
        <div className="mx-auto flex items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <NavLink to="/app" className="flex min-w-0 items-center gap-2 rounded-lg">
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[var(--highlight)] text-sm font-bold text-[var(--highlight-fg)]"
            >
              L
            </span>
            <span className="truncate text-base font-semibold tracking-tight sm:text-lg">
              Levup
            </span>
          </NavLink>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <ThemeToggle />
            <Button asChild variant="secondary" className="min-h-[44px] min-w-[44px] px-2.5 py-2">
              <NavLink to="/app/settings" aria-label="Settings">
                <Settings className="h-4 w-4" aria-hidden="true" />
              </NavLink>
            </Button>
            <Button
              variant="secondary"
              onClick={handleSignOut}
              aria-label="Sign out"
              className="min-h-[44px] min-w-[44px] px-2.5 py-2"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <XpFeedbackBanner />
      <main
        key={location.pathname}
        id="main-content"
        className="levup-page-enter mx-auto w-full min-w-0 max-w-5xl flex-1 px-4 pb-24 pt-6 sm:px-6 lg:px-8 lg:py-8"
      >
        {showDeferredUpdateBanner ? (
          <div
            role="status"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--status-info-border)] bg-[var(--status-info-bg)] px-4 py-3 text-sm text-[var(--status-info-text)]"
          >
            <span>A new version of Levup is ready.</span>
            <Button variant="secondary" onClick={() => void applyPwaUpdate()}>
              Refresh now
            </Button>
          </div>
        ) : null}
        {children}
      </main>

      {/* Mobile & Tablet Fixed Bottom Navigation (< 1024px) */}
      <nav
        aria-label="Bottom navigation"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border-subtle)] bg-[var(--bg-elevated)] pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        <div className="grid grid-cols-5">
          {MOBILE_BOTTOM_NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `levup-nav-link flex min-h-[56px] flex-col items-center justify-center gap-1 px-1 py-2 text-[11px] font-medium ${
                  isActive
                    ? 'bg-[var(--bg-interactive)] text-[var(--highlight)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-main)]'
                }`
              }
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{label}</span>
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
