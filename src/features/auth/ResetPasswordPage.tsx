import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { Button } from '@/shared/components/Button';
import { PasswordInput } from '@/shared/components/PasswordInput';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { updatePassword } from '@/features/auth/authService';
import { useAuth } from '@/features/auth/useAuth';
import { resetPasswordSchema } from '@/features/auth/validation';
import { LoadingState } from '@/shared/components/LoadingState';

export function ResetPasswordPage() {
  const { isConfigured, session, isLoading } = useAuth();
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ password?: string; confirmPassword?: string }>(
    {},
  );
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setIsSubmitting(true);
    try {
      await updatePassword(parsed.data);
      navigate('/app', { replace: true });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Choose a new password"
      subtitle="Set a new password for your Levup account."
    >
      {formError ? (
        <StatusBanner tone="error" title="Password update failed">
          {formError}
        </StatusBanner>
      ) : null}

      {isLoading ? (
        <LoadingState message="Verifying recovery session…" />
      ) : !session ? (
        <StatusBanner tone="info" title="Recovery link required">
          Open the password reset link from your email to set a new password, or{' '}
          <Link to="/forgot-password" className="font-medium underline">
            request a new link
          </Link>
          .
        </StatusBanner>
      ) : (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <PasswordInput
            label="New password"
            name="password"
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            error={fieldErrors.password}
            hint="Use at least 8 characters."
            required
          />

          <PasswordInput
            label="Confirm new password"
            name="confirmPassword"
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            error={fieldErrors.confirmPassword}
            required
          />

          <Button type="submit" disabled={isSubmitting || !isConfigured}>
            {isSubmitting ? 'Updating…' : 'Update password'}
          </Button>
        </form>
      )}

      <p className="text-center text-sm text-[var(--text-secondary)]">
        <Link
          to="/login"
          className="font-medium text-[var(--accent-primary)] underline-offset-4 hover:underline"
        >
          Return to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
