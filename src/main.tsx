import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { App } from '@/app/App';
import { useFocusStore } from '@/features/focus/useFocusStore';
import { setPwaUpdateHandler } from '@/shared/utils/pwaUpdate';
import '@/styles/global.css';

// Register service worker in prompt mode; defer update prompt while a focus session is active.
if ('serviceWorker' in navigator) {
  const updateSW = registerSW({
    immediate: false,
    onNeedRefresh() {
      useFocusStore.getState().setPwaUpdatePending(true);
    },
  });
  setPwaUpdateHandler(updateSW);
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
