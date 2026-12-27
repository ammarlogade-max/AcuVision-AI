import { createClient, SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = (import.meta as any).env?.VITE_SUPABASE_URL || '';
const SUPABASE_ANON_KEY = (import.meta as any).env?.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

export async function fetchSupabaseAlerts(siteId?: string) {
  if (!supabase) return null;
  let query = supabase.from('alerts').select('*').order('created_at', { ascending: false });
  if (siteId) query = query.eq('site_id', siteId);
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export async function triageSupabaseAlert(alertId: string, status: string, notes?: string) {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('alerts')
    .update({
      status,
      review_notes: notes,
      reviewed_at: new Date().toISOString(),
    })
    .eq('id', alertId)
    .select()
    .single();
  if (error) throw error;
  return data;
}
