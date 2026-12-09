import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../types/database.ts';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const MENSAGEM_SUPABASE_NAO_CONFIGURADO =
  'Configuração ausente: defina VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY no arquivo .env.local e reinicie o servidor.';

export const supabaseConfigurado: boolean =
  Boolean(supabaseUrl) &&
  Boolean(supabaseAnonKey) &&
  supabaseUrl.startsWith('https://');

export const supabase: SupabaseClient<Database> | null = supabaseConfigurado
  ? createClient<Database>(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
      realtime: {
        params: {
          eventsPerSecond: 10,
        },
      },
    })
  : null;

export function exigirSupabaseConfigurado(): SupabaseClient<Database> {
  if (!supabaseConfigurado || !supabase) {
    throw new Error(MENSAGEM_SUPABASE_NAO_CONFIGURADO);
  }
  return supabase;
}
