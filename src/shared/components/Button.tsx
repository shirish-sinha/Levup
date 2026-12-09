import { Slot } from '@radix-ui/react-slot';
import type { ButtonHTMLAttributes } from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'destructive';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  asChild?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[var(--accent-primary)] text-[var(--accent-primary-fg)] hover:bg-[var(--accent-primary-hover)] border border-transparent font-semibold',
  secondary:
    'bg-[var(--bg-elevated)] text-[var(--text-main)] hover:bg-[var(--bg-interactive)] hover:border-[var(--border-strong)] border border-[var(--border-subtle)] font-medium',
  ghost:
    'bg-transparent text-[var(--text-main)] hover:bg-[var(--bg-interactive)] border border-transparent font-medium',
  destructive:
    'bg-[var(--status-error-bg)] text-[var(--status-error-text)] border border-[var(--status-error-border)] hover:brightness-110 font-semibold',
};

export function Button({
  variant = 'primary',
  asChild = false,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot : 'button';
  return (
    <Comp
      type={asChild ? undefined : type}
      className={`levup-btn inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm transition-[background-color,border-color,color,filter,transform] duration-150 ease-out active:enabled:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-55 ${VARIANT_CLASSES[variant]} ${className}`}
      {...props}
    />
  );
}
