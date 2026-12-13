import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";
import { Counts, describe, SegmentDef } from "@/lib/segments";

export default function SegmentosPage() {
  return (
    <main className="mx-auto max-w-6xl p-8">
      <div className="mb-1 flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Segmentos</h1>
        <Link href="/segmentos/nuevo" className="rounded bg-zinc-900 px-4 py-1.5 text-sm text-white">+ Nuevo segmento</Link>
      </div>
      <p className="mb-6 max-w-3xl text-sm text-zinc-600">
        Cada segmento guarda una <strong>regla</strong>, no una lista. Los recuentos se calculan ahora mismo con los
        datos actuales: si mañana alguien compra o da su consentimiento, el número cambia solo. Nadie sin
        consentimiento de email entra en ninguna audiencia.
      </p>
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando…</p>}>
        <SegmentList />
      </Suspense>
    </main>
  );
}

async function SegmentList() {
  await connection();
  const supabase = getSupabase();
  if (!supabase) return <p className="text-red-700">Falta configurar la conexión con la base de datos.</p>;
  const { data, error } = await supabase.from("segment").select("*").order("segment_id");
  if (error) return <p className="text-red-700">Error: {error.message}</p>;

  const segs = await Promise.all(
    (data ?? []).map(async (s) => {
      const { data: c } = await supabase.rpc("segment_counts", { def: s.definition_json }).single();
      return { ...s, counts: c as Counts | null };
    }),
  );

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {segs.map((s) => {
        const def = s.definition_json as SegmentDef;
        return (
          <Link key={s.segment_id} href={`/segmentos/${s.segment_id}`} className="block rounded border border-zinc-200 p-4 hover:border-zinc-400 hover:bg-zinc-50">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs uppercase tracking-wide text-zinc-500">{def.kind === "journey" ? "Journey" : "Segmento"}</div>
                <div className="font-medium">{s.name}</div>
              </div>
              <div className="text-right">
                <div className="text-2xl font-semibold">{s.counts?.audience ?? "–"}</div>
                <div className="text-xs text-zinc-500">personas ahora</div>
              </div>
            </div>
            <ul className="mt-2 list-disc pl-5 text-xs text-zinc-600">
              {describe(def).map((d) => <li key={d}>{d}</li>)}
            </ul>
            {s.counts && (
              <div className="mt-2 text-xs text-amber-800">
                {s.counts.excluded_no_consent} más cumplen la regla pero no tienen consentimiento
              </div>
            )}
          </Link>
        );
      })}
    </div>
  );
}
