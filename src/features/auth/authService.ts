import type { Session, User } from '@supabase/supabase-js';
import { requireSupabaseClient } from '@/infrastructure/supabase/client';
import type { ProfileRow, ThemeMode, UserSettingsRow } from '@/infrastructure/supabase/types';
import {
  forgotPasswordSchema,
  loginSchema,
  profileUpdateSchema,
  resetPasswordSchema,
  signupSchema,
  type ForgotPasswordInput,
  type LoginInput,
  type ProfileUpdateInput,
  type ResetPasswordInput,
  type SignupInput,
} from './validation';

export interface SignUpResult {
  user: User | null;
  session: Session | null;
  needsEmailVerification: boolean;
}

export async function signUpWithEmail(input: SignupInput): Promise<SignUpResult> {
  const validated = signupSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase.auth.signUp({
    email: validated.email,
    password: validated.password,
    options: {
      data: {
        display_name: validated.displayName,
      },
      emailRedirectTo: `${window.location.origin}/login`,
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  return {
    user: data.user,
    session: data.session,
    needsEmailVerification: Boolean(data.user && !data.session),
  };
}

export async function signInWithEmail(input: LoginInput): Promise<Session> {
  const validated = loginSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase.auth.signInWithPassword({
    email: validated.email,
    password: validated.password,
  });

  if (error) {
    throw new Error(error.message);
  }

  if (!data.session) {
    throw new Error('Sign-in succeeded, but no active session was returned.');
  }

  return data.session;
}

export async function signOutUser(): Promise<void> {
  const supabase = requireSupabaseClient();
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(error.message);
  }
}

export async function resendVerificationEmail(email: string): Promise<void> {
  const validated = forgotPasswordSchema.parse({ email });
  const supabase = requireSupabaseClient();

  const { error } = await supabase.auth.resend({
    type: 'signup',
    email: validated.email,
    options: {
      emailRedirectTo: `${window.location.origin}/login`,
    },
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function requestPasswordReset(input: ForgotPasswordInput): Promise<void> {
  const validated = forgotPasswordSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { error } = await supabase.auth.resetPasswordForEmail(validated.email, {
    redirectTo: `${window.location.origin}/reset-password`,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function updatePassword(input: ResetPasswordInput): Promise<void> {
  const validated = resetPasswordSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { error } = await supabase.auth.updateUser({
    password: validated.password,
  });

  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchOwnProfile(userId: string): Promise<ProfileRow> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (data) {
    return data;
  }

  const { data: created, error: createError } = await supabase
    .from('profiles')
    .upsert({ id: userId, display_name: '', timezone: 'UTC' }, { onConflict: 'id' })
    .select('*')
    .single();

  if (createError) {
    throw new Error(createError.message);
  }

  return created;
}

export async function updateOwnProfile(
  userId: string,
  input: ProfileUpdateInput,
): Promise<ProfileRow> {
  const validated = profileUpdateSchema.parse(input);
  const supabase = requireSupabaseClient();

  const { data, error } = await supabase
    .from('profiles')
    .update({
      display_name: validated.display_name,
      timezone: validated.timezone,
    })
    .eq('id', userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}

export async function fetchOwnSettings(userId: string): Promise<UserSettingsRow> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('user_settings')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (data) {
    return data;
  }

  const { data: created, error: createError } = await supabase
    .from('user_settings')
    .upsert({ user_id: userId, theme: 'dark', reduced_motion: false }, { onConflict: 'user_id' })
    .select('*')
    .single();

  if (createError) {
    throw new Error(createError.message);
  }

  return created;
}

export async function updateOwnSettings(
  userId: string,
  patch: { theme?: ThemeMode; reduced_motion?: boolean },
): Promise<UserSettingsRow> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('user_settings')
    .update(patch)
    .eq('user_id', userId)
    .select('*')
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data;
}
