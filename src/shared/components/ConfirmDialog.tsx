import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Button } from './Button';
import { StatusBanner } from './StatusBanner';

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Cancel',
  tone = 'default',
  isPending = false,
  error = null,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'default' | 'destructive';
  isPending?: boolean;
  error?: string | null;
  onConfirm: () => void;
}) {
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (open && document.activeElement instanceof HTMLElement) {
      triggerRef.current = document.activeElement;
    }
  }, [open]);

  return (
    <DialogPrimitive.Root
      open={open}
      onOpenChange={(nextOpen) => {
        if (isPending && !nextOpen) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="levup-dialog-overlay fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px]" />
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center p-4">
          <DialogPrimitive.Content
            onInteractOutside={(e) => {
              if (isPending) e.preventDefault();
            }}
            onEscapeKeyDown={(e) => {
              if (isPending) e.preventDefault();
            }}
            onCloseAutoFocus={(e) => {
              if (triggerRef.current) {
                e.preventDefault();
                triggerRef.current.focus();
              }
            }}
            className="levup-dialog-content pointer-events-auto max-h-[calc(100vh-2rem)] w-full max-w-md overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 text-[var(--text-main)] shadow-[var(--shadow-card)]"
          >
          <div className="flex items-start justify-between gap-4">
            <DialogPrimitive.Title className="text-lg font-semibold text-[var(--text-main)]">
              {title}
            </DialogPrimitive.Title>
            <DialogPrimitive.Close asChild>
              <button
                type="button"
                disabled={isPending}
                aria-label="Close dialog"
                className="rounded-md p-1 text-[var(--text-secondary)] transition-colors duration-150 hover:bg-[var(--bg-interactive)] hover:text-[var(--text-main)] disabled:cursor-not-allowed disabled:opacity-50"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </DialogPrimitive.Close>
          </div>

          <DialogPrimitive.Description className="mt-2 text-sm text-[var(--text-secondary)]">
            {description}
          </DialogPrimitive.Description>

          {error ? (
            <div className="mt-4">
              <StatusBanner tone="error">{error}</StatusBanner>
            </div>
          ) : null}

          <div className="mt-6 flex flex-wrap justify-end gap-2">
            <DialogPrimitive.Close asChild>
              <Button variant="secondary" disabled={isPending}>
                {cancelLabel}
              </Button>
            </DialogPrimitive.Close>
            <Button
              variant={tone === 'destructive' ? 'destructive' : 'primary'}
              disabled={isPending}
              onClick={onConfirm}
            >
              {isPending ? 'Working…' : confirmLabel}
            </Button>
          </div>
        </DialogPrimitive.Content>
        </div>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
