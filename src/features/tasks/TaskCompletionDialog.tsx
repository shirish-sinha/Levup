import { ConfirmDialog } from '@/shared/components/ConfirmDialog';

export function TaskCompletionDialog({
  taskTitle,
  open,
  onOpenChange,
  isPending,
  error,
  onConfirm,
}: {
  taskTitle: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isPending: boolean;
  error: string | null;
  onConfirm: () => void;
}) {
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Complete task?"
      description={
        taskTitle
          ? `Mark "${taskTitle}" as completed? You can reopen it later if needed.`
          : 'Mark this task as completed?'
      }
      confirmLabel="Complete Task"
      cancelLabel="Cancel"
      isPending={isPending}
      error={error}
      onConfirm={onConfirm}
    />
  );
}
