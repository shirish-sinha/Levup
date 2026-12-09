import { requireSupabaseClient } from '@/infrastructure/supabase/client';
import type {
  XpDailyTotalRow,
  XpEventRow,
  XpSourceType,
} from '@/infrastructure/supabase/types';

export async function fetchLifetimeXp(userId: string): Promise<number> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('user_xp_totals')
    .select('lifetime_xp')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  return data?.lifetime_xp ?? 0;
}

export async function fetchDailyXpTotal(
  userId: string,
  localDate: string,
): Promise<XpDailyTotalRow | null> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('xp_daily_totals')
    .select('*')
    .eq('user_id', userId)
    .eq('local_date', localDate)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  return data ?? null;
}

export async function listRecentXpEvents(
  userId: string,
  limit = 15,
): Promise<XpEventRow[]> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('xp_events')
    .select('*')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(error.message);
  }
  return data ?? [];
}

export async function fetchXpEventForSource(
  userId: string,
  sourceType: XpSourceType,
  sourceId: string,
): Promise<XpEventRow | null> {
  const supabase = requireSupabaseClient();
  const { data, error } = await supabase
    .from('xp_events')
    .select('*')
    .eq('user_id', userId)
    .eq('source_type', sourceType)
    .eq('source_id', sourceId)
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }
  return data ?? null;
}
