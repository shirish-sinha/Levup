import type { HTMLAttributes } from 'react';

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevated?: boolean;
  interactive?: boolean;
}

export function Card({
  elevated = false,
  interactive = false,
  className = '',
  ...props
}: CardProps) {
  return (
    <div
      className={`rounded-xl border border-[var(--border-subtle)] p-6 shadow-[var(--shadow-card)] ${
        elevated ? 'bg-[var(--bg-elevated)]' : 'bg-[var(--bg-card)]'
      } ${interactive ? 'levup-card-interactive' : ''} ${className}`}
      {...props}
    />
  );
}
