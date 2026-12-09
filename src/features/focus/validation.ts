import { z } from 'zod';

export interface FocusPreset {
  id: string;
  label: string;
  focusMinutes: number;
  breakMinutes: number;
}

export const FOCUS_PRESETS: readonly FocusPreset[] = [
  { id: '25-5', label: '25 / 5', focusMinutes: 25, breakMinutes: 5 },
  { id: '15-3', label: '15 / 3', focusMinutes: 15, breakMinutes: 3 },
  { id: '45-10', label: '45 / 10', focusMinutes: 45, breakMinutes: 10 },
];

export const focusConfigSchema = z.object({
  focusMinutes: z
    .number()
    .int('Focus duration must be a whole number of minutes.')
    .min(1, 'Focus duration must be at least 1 minute.')
    .max(180, 'Focus duration cannot exceed 180 minutes.'),
  breakMinutes: z
    .number()
    .int('Break duration must be a whole number of minutes.')
    .min(1, 'Break duration must be at least 1 minute.')
    .max(60, 'Break duration cannot exceed 60 minutes.'),
  longBreakEnabled: z.boolean(),
  sessionsBeforeLongBreak: z
    .number()
    .int('Sessions before long break must be a whole number.')
    .min(2, 'Long break interval must be at least 2 sessions.')
    .max(10, 'Long break interval cannot exceed 10 sessions.'),
  longBreakMinutes: z
    .number()
    .int('Long break duration must be a whole number of minutes.')
    .min(5, 'Long break must be at least 5 minutes.')
    .max(60, 'Long break cannot exceed 60 minutes.'),
});

export type FocusConfig = z.infer<typeof focusConfigSchema>;

export const DEFAULT_FOCUS_CONFIG: FocusConfig = {
  focusMinutes: 25,
  breakMinutes: 5,
  longBreakEnabled: true,
  sessionsBeforeLongBreak: 4,
  longBreakMinutes: 15,
};
