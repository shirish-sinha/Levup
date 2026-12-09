import { createContext } from 'react';
import type { ThemeMode } from '@/shared/types/theme';

export interface ThemeContextValue {
  theme: ThemeMode;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  reducedMotion: boolean;
  setReducedMotion: (enabled: boolean) => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);
