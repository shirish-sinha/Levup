let updateCallback: ((reloadPage?: boolean) => Promise<void>) | null = null;

export function setPwaUpdateHandler(fn: (reloadPage?: boolean) => Promise<void>): void {
  updateCallback = fn;
}

export async function applyPwaUpdate(): Promise<void> {
  if (updateCallback) {
    await updateCallback(true);
  } else {
    window.location.reload();
  }
}
