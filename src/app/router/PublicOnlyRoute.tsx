import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '@/features/auth/useAuth';
import { LoadingState } from '@/shared/components/LoadingState';

export function PublicOnlyRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return <LoadingState message="Checking your session…" />;
  }

  if (user) {
    return <Navigate to="/app" replace />;
  }

  return <>{children}</>;
}
