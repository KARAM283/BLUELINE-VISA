import { createClient } from '@supabase/supabase-js'

const viteEnv = (import.meta as ImportMeta & { readonly env: { readonly VITE_SUPABASE_URL?: string; readonly VITE_SUPABASE_ANON_KEY?: string } }).env
const url = viteEnv.VITE_SUPABASE_URL
const anonKey = viteEnv.VITE_SUPABASE_ANON_KEY

export const isSupabaseConfigured = Boolean(url && anonKey)
export const supabase = isSupabaseConfigured ? createClient(url!, anonKey!, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
}) : null