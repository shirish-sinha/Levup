import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { Button } from '@/shared/components/Button';
import { Input } from '@/shared/components/Input';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { requestPasswordReset } from '@/features/auth/authService';
import { useAuth } from '@/features/auth/useAuth';
import { forgotPasswordSchema } from '@/features/auth/validation';

export function ForgotPasswordPage() {
  const { isConfigured } = useAuth();
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setEmailError(undefined);
    setFormError(null);

    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setEmailError(parsed.error.flatten().fieldErrors.email?.[0]);
      return;
    }

    setIsSubmitting(true);
    try {
      await requestPasswordReset(parsed.data);
      setSent(true);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to send recovery email.');
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle="Enter your email and we will send a recovery link."
    >
      {sent ? (
        <StatusBanner tone="success" title="Recovery email sent">
          If an account exists for <strong>{email}</strong>, a password reset link is on its way.
        </StatusBanner>
      ) : null}

      {formError ? (
        <StatusBanner tone="error" title="Request failed">
          {formError}
        </StatusBanner>
      ) : null}

      {!sent ? (
        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <Input
            label="Email"
            type="email"
            name="email"
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            error={emailError}
            placeholder="you@example.com"
            required
          />
          <Button type="submit" disabled={isSubmitting || !isConfigured}>
            {isSubmitting ? 'Sending link…' : 'Send reset link'}
          </Button>
        </form>
      ) : null}

      <p className="text-center text-sm text-[var(--text-secondary)]">
        <Link
          to="/login"
          className="font-medium text-[var(--accent-primary)] underline-offset-4 hover:underline"
        >
          Back to sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
