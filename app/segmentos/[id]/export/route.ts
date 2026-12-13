import { getSupabase } from "@/lib/supabase";
import type { SegmentDef } from "@/lib/segments";

// Exporta la audiencia ACTUAL del segmento con el mínimo de campos para una campaña de email.
// Usa la misma función que la pantalla, así que el número de filas coincide con el recuento.
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const segId = Number(id);
  if (!Number.isInteger(segId) || segId <= 0) return new Response("Segmento no válido", { status: 400 });

  const supabase = getSupabase();
  if (!supabase) return new Response("Sin conexión con la base de datos", { status: 500 });

  const { data: seg } = await supabase.from("segment").select("name, definition_json").eq("segment_id", segId).maybeSingle();
  if (!seg) return new Response("Segmento no encontrado", { status: 404 });
  const def = seg.definition_json as SegmentDef;
  const isJourney = def.kind === "journey";

  const rows: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase.rpc("segment_members", { def }).range(from, from + 999);
    if (error) return new Response(error.message, { status: 500 });
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) break;
  }

  const cols = ["contact_id", "first_name", "email_norm", "preferred_style", "preferred_price_band", ...(isJourney ? ["grupo"] : [])];
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = "﻿" + [cols.join(","), ...rows.map((r) => cols.map((c) => esc(r[c])).join(","))].join("\n") + "\n";
  const slug = seg.name.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="segmento-${segId}-${slug}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
