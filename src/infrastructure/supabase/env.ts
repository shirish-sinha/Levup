import { z } from 'zod';

const supabaseEnvSchema = z.object({
  VITE_SUPABASE_URL: z.string().url(),
  VITE_SUPABASE_ANON_KEY: z.string().min(20),
});

export interface SupabaseConfigStatus {
  isConfigured: boolean;
  url: string | null;
  anonKey: string | null;
  error: string | null;
}

export function getSupabaseConfig(): SupabaseConfigStatus {
  const rawUrl = import.meta.env.VITE_SUPABASE_URL;
  const rawAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

  if (!rawUrl || !rawAnonKey) {
    return {
      isConfigured: false,
      url: null,
      anonKey: null,
      error:
        'Supabase environment variables (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY) are not configured.',
    };
  }

  const parsed = supabaseEnvSchema.safeParse({
    VITE_SUPABASE_URL: rawUrl,
    VITE_SUPABASE_ANON_KEY: rawAnonKey,
  });

  if (!parsed.success) {
    return {
      isConfigured: false,
      url: null,
      anonKey: null,
      error: 'Supabase environment variables are present but invalid.',
    };
  }

  return {
    isConfigured: true,
    url: parsed.data.VITE_SUPABASE_URL,
    anonKey: parsed.data.VITE_SUPABASE_ANON_KEY,
    error: null,
  };
}
