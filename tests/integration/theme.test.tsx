import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { useTheme } from '@/app/providers/useTheme';
import { ThemeToggle } from '@/shared/components/ThemeToggle';
import { REDUCED_MOTION_STORAGE_KEY, THEME_STORAGE_KEY } from '@/shared/types/theme';

function ThemeTestHarness() {
  const { theme, reducedMotion, setReducedMotion } = useTheme();
  return (
    <div>
      <span data-testid="current-theme">{theme}</span>
      <span data-testid="reduced-motion">{String(reducedMotion)}</span>
      <ThemeToggle />
      <button type="button" onClick={() => setReducedMotion(!reducedMotion)}>
        Toggle motion
      </button>
    </div>
  );
}

describe('ThemeProvider & ThemeToggle', () => {
  it('defaults to dark theme for first-time users', () => {
    render(
      <ThemeProvider>
        <ThemeTestHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('current-theme')).toHaveTextContent('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
  });

  it('switches between dark and light themes and persists the selection', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <ThemeTestHarness />
      </ThemeProvider>,
    );

    const toggleButton = screen.getByRole('button', { name: /switch to light theme/i });
    await user.click(toggleButton);

    expect(screen.getByTestId('current-theme')).toHaveTextContent('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
  });

  it('restores persisted theme and reduced motion from localStorage', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(THEME_STORAGE_KEY, 'light');
    window.localStorage.setItem(REDUCED_MOTION_STORAGE_KEY, 'true');

    render(
      <ThemeProvider>
        <ThemeTestHarness />
      </ThemeProvider>,
    );

    expect(screen.getByTestId('current-theme')).toHaveTextContent('light');
    expect(screen.getByTestId('reduced-motion')).toHaveTextContent('true');
    expect(document.documentElement.getAttribute('data-reduced-motion')).toBe('true');

    await user.click(screen.getByRole('button', { name: /toggle motion/i }));
    expect(window.localStorage.getItem(REDUCED_MOTION_STORAGE_KEY)).toBe('false');
  });
});
