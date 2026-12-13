import { getSupabase } from "@/lib/supabase";

// Supabase pausa los proyectos gratuitos tras 7 días sin actividad. Vercel llama a esta ruta
// varias veces al día (ver vercel.json) para que la web siga funcionando hasta que se corrija.
// Solo lee: un recuento de contactos.
export async function GET() {
  const supabase = getSupabase();
  if (!supabase) return Response.json({ ok: false, error: "sin conexión" }, { status: 500 });
  const { count, error } = await supabase.from("contact").select("contact_id", { count: "exact", head: true })
    .is("merged_into", null);
  if (error) return Response.json({ ok: false, error: error.message }, { status: 500 });
  return Response.json({ ok: true, contacts: count, at: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
