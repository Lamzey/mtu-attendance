import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabasePublishableKey) {
  throw new Error(
    'Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'
  );
}

const globalForSupabase = globalThis as typeof globalThis & {
  __mtuSupabaseClient?: SupabaseClient;
};

export const supabase: SupabaseClient =
  globalForSupabase.__mtuSupabaseClient ??
  createClient(supabaseUrl, supabasePublishableKey);

if (!globalForSupabase.__mtuSupabaseClient) {
  globalForSupabase.__mtuSupabaseClient = supabase;
}