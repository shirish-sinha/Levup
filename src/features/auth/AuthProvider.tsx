import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { useFocusStore } from '@/features/focus/useFocusStore';
import { useXpFeedbackStore } from '@/features/progression/useXpFeedbackStore';
import { getSupabaseClient } from '@/infrastructure/supabase/client';
import { getSupabaseConfig } from '@/infrastructure/supabase/env';
import { AuthContext, type AuthContextValue } from './authContext';
import { signOutUser } from './authService';

export function AuthProvider({ children }: { children: ReactNode }) {
  const config = useMemo(() => getSupabaseConfig(), []);
  const [session, setSession] = useState<Session | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(() => Boolean(getSupabaseClient()));

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data, error }) => {
        if (!isMounted) return;
        if (!error) {
          setSession(data.session);
          useFocusStore.getState().syncUserContext(data.session?.user?.id ?? null);
        }
        setIsLoading(false);
      })
      .catch(() => {
        if (!isMounted) return;
        setIsLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      setSession(nextSession);
      useFocusStore.getState().syncUserContext(nextSession?.user?.id ?? null);
      setIsLoading(false);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const signOut = useCallback(async () => {
    await signOutUser();
    useFocusStore.getState().syncUserContext(null);
    useXpFeedbackStore.getState().reset();
    setSession(null);
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: session?.user ?? null,
      session,
      isLoading,
      isConfigured: config.isConfigured,
      configError: config.error,
      signOut,
    }),
    [session, isLoading, config.isConfigured, config.error, signOut],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
