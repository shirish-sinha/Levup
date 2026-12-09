import { Button } from './Button';
import { StatusBanner } from './StatusBanner';

export function ConflictBanner({
  message,
  onUseServer,
  onOverwriteWithMine,
  isBusy = false,
}: {
  message: string;
  onUseServer: () => void;
  onOverwriteWithMine: () => void;
  isBusy?: boolean;
}) {
  return (
    <StatusBanner tone="error" title="Update conflict detected">
      <p className="mb-3">{message}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={onUseServer} disabled={isBusy}>
          Use server version
        </Button>
        <Button variant="primary" onClick={onOverwriteWithMine} disabled={isBusy}>
          Keep my edits
        </Button>
      </div>
    </StatusBanner>
  );
}
