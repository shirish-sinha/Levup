import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AuthLayout } from '@/app/layouts/AuthLayout';
import { Button } from '@/shared/components/Button';
import { Input } from '@/shared/components/Input';
import { PasswordInput } from '@/shared/components/PasswordInput';
import { StatusBanner } from '@/shared/components/StatusBanner';
import { resendVerificationEmail, signUpWithEmail } from '@/features/auth/authService';
import { useAuth } from '@/features/auth/useAuth';
import { signupSchema } from '@/features/auth/validation';

export function SignupPage() {
  const { isConfigured } = useAuth();
  const navigate = useNavigate();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    displayName?: string;
    email?: string;
    password?: string;
    confirmPassword?: string;
  }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);
  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFieldErrors({});
    setFormError(null);

    const parsed = signupSchema.safeParse({
      displayName,
      email,
      password,
      confirmPassword,
    });

    if (!parsed.success) {
      const flat = parsed.error.flatten().fieldErrors;
      setFieldErrors({
        displayName: flat.displayName?.[0],
        email: flat.email?.[0],
        password: flat.password?.[0],
        confirmPassword: flat.confirmPassword?.[0],
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await signUpWithEmail(parsed.data);
      if (result.needsEmailVerification) {
        setVerificationEmail(parsed.data.email);
      } else if (result.session) {
        navigate('/app', { replace: true });
      }
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to create account.');
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleResend() {
    if (!verificationEmail) return;
    setResendMessage(null);
    setFormError(null);
    try {
      await resendVerificationEmail(verificationEmail);
      setResendMessage('Verification email sent again. Please check your inbox.');
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not resend verification email.');
    }
  }

  if (verificationEmail) {
    return (
      <AuthLayout
        title="Verify your email"
        subtitle="One quick step before you start."
      >
        <StatusBanner tone="success" title="Account created">
          We sent a verification link to <strong>{verificationEmail}</strong>. Open the link in
          your inbox, then sign in.
        </StatusBanner>

        {resendMessage ? <StatusBanner tone="info">{resendMessage}</StatusBanner> : null}
        {formError ? <StatusBanner tone="error">{formError}</StatusBanner> : null}

        <div className="flex flex-col gap-3">
          <Button variant="secondary" onClick={handleResend}>
            Resend verification email
          </Button>
          <Button asChild>
            <Link to="/login">Go to sign in</Link>
          </Button>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Create your account"
      subtitle="A calm space to organise tasks, focus, and personal growth."
    >
      {formError ? (
        <StatusBanner tone="error" title="Could not create account">
          {formError}
        </StatusBanner>
      ) : null}

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
        <Input
          label="Display name"
          type="text"
          name="displayName"
          autoComplete="name"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          error={fieldErrors.displayName}
          placeholder="Alex"
          required
        />

        <Input
          label="Email"
          type="email"
          name="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={fieldErrors.email}
          placeholder="you@example.com"
          required
        />

        <PasswordInput
          label="Password"
          name="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={fieldErrors.password}
          hint="Use at least 8 characters."
          placeholder="••••••••"
          required
        />

        <PasswordInput
          label="Confirm password"
          name="confirmPassword"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          error={fieldErrors.confirmPassword}
          placeholder="••••••••"
          required
        />

        <Button type="submit" disabled={isSubmitting || !isConfigured}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>

      <p className="text-center text-sm text-[var(--text-secondary)]">
        Already have an account?{' '}
        <Link
          to="/login"
          className="font-medium text-[var(--accent-primary)] underline-offset-4 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
