import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Session, User } from '@supabase/supabase-js';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '@/app/providers/ThemeProvider';
import { AuthContext, type AuthContextValue } from '@/features/auth/authContext';
import { LoginPage } from '@/features/auth/LoginPage';
import { ResetPasswordPage } from '@/features/auth/ResetPasswordPage';
import { SignupPage } from '@/features/auth/SignupPage';
import { PasswordInput } from '@/shared/components/PasswordInput';

function renderAuthPage(node: React.ReactNode, authOverrides: Partial<AuthContextValue> = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  const authValue: AuthContextValue = {
    user: null,
    session: null,
    isLoading: false,
    isConfigured: true,
    configError: null,
    signOut: vi.fn().mockResolvedValue(undefined),
    ...authOverrides,
  };

  return render(
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthContext.Provider value={authValue}>
          <MemoryRouter>{node}</MemoryRouter>
        </AuthContext.Provider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

describe('PasswordInput & Auth Password Visibility Toggles', () => {
  it('hides password by default, toggles on click, preserves value, and does not submit form', async () => {
    const user = userEvent.setup();
    const handleSubmit = vi.fn((e: React.FormEvent) => e.preventDefault());

    function FormHarness() {
      const [val, setVal] = useState('');
      return (
        <form onSubmit={handleSubmit}>
          <PasswordInput
            label="Password"
            value={val}
            onChange={(e) => setVal(e.target.value)}
          />
          <button type="submit">Submit</button>
        </form>
      );
    }

    render(<FormHarness />);

    const input = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    expect(input.type).toBe('password');

    await user.type(input, 'my-secret-pass');
    expect(input.value).toBe('my-secret-pass');

    const showBtn = screen.getByRole('button', { name: /show password/i });
    expect(showBtn).toHaveAttribute('type', 'button');
    await user.click(showBtn);

    expect(input.type).toBe('text');
    expect(input.value).toBe('my-secret-pass');
    expect(handleSubmit).not.toHaveBeenCalled();

    const hideBtn = screen.getByRole('button', { name: /hide password/i });
    await user.click(hideBtn);

    expect(input.type).toBe('password');
    expect(input.value).toBe('my-secret-pass');
    expect(handleSubmit).not.toHaveBeenCalled();
  });

  it('supports keyboard activation (Tab + Enter/Space) for toggling', async () => {
    const user = userEvent.setup();
    render(<PasswordInput label="Password" defaultValue="keyboard123" />);

    const input = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    const toggleBtn = screen.getByRole('button', { name: /show password/i });

    input.focus();
    await user.tab();
    expect(toggleBtn).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(input.type).toBe('text');

    await user.keyboard(' ');
    expect(input.type).toBe('password');
  });

  it('renders password toggle on LoginPage', async () => {
    const user = userEvent.setup();
    renderAuthPage(<LoginPage />);

    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    expect(passwordInput.type).toBe('password');

    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(passwordInput.type).toBe('text');
  });

  it('keeps SignupPage password and confirm password visibility independent', async () => {
    const user = userEvent.setup();
    renderAuthPage(<SignupPage />);

    const passwordInput = screen.getByLabelText(/^password$/i) as HTMLInputElement;
    const confirmInput = screen.getByLabelText(/^confirm password$/i) as HTMLInputElement;

    expect(passwordInput.type).toBe('password');
    expect(confirmInput.type).toBe('password');

    await user.click(screen.getByRole('button', { name: /^show password$/i }));
    expect(passwordInput.type).toBe('text');
    expect(confirmInput.type).toBe('password');

    await user.click(screen.getByRole('button', { name: /^show confirm password$/i }));
    expect(passwordInput.type).toBe('text');
    expect(confirmInput.type).toBe('text');

    await user.click(screen.getByRole('button', { name: /^hide password$/i }));
    expect(passwordInput.type).toBe('password');
    expect(confirmInput.type).toBe('text');
  });

  it('renders independent password toggles on ResetPasswordPage when recovery session exists', async () => {
    const user = userEvent.setup();
    const mockUser = { id: 'user-1', email: 'alex@example.com' } as User;
    const mockSession = { user: mockUser } as Session;

    renderAuthPage(<ResetPasswordPage />, { user: mockUser, session: mockSession });

    const newPasswordInput = screen.getByLabelText(/^new password$/i) as HTMLInputElement;
    const confirmNewInput = screen.getByLabelText(/^confirm new password$/i) as HTMLInputElement;

    expect(newPasswordInput.type).toBe('password');
    expect(confirmNewInput.type).toBe('password');

    await user.click(screen.getByRole('button', { name: /^show new password$/i }));
    expect(newPasswordInput.type).toBe('text');
    expect(confirmNewInput.type).toBe('password');
  });
});
