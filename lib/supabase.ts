import { createClient, SupabaseClient } from "@supabase/supabase-js";

// Cliente de solo lectura. Usa la anon key, que es pública por diseño:
// la base de datos solo permite LEER a este cliente (ver supabase/schema.sql).
export function getSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}
