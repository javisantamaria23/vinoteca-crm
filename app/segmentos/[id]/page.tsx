import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSupabase } from "@/lib/supabase";
import { Counts, describe, SegmentDef } from "@/lib/segments";
import { eur, fdate } from "@/lib/format";
import { StageBadge } from "@/components/badges";

type Params = Promise<{ id: string }>;

type Member = {
  contact_id: number; full_name: string; email_norm: string; city: string | null; lifecycle_stage: string;
  preferred_style: string | null; purchases_total: number; spend_12m_eur: number; last_purchase_on: string | null; grupo: string;
};

export default function SegmentPage({ params }: { params: Params }) {
  return (
    <main className="mx-auto max-w-6xl p-8">
      <Link href="/segmentos" className="text-sm text-zinc-500 hover:underline">← Segmentos</Link>
      <Suspense fallback={<p className="mt-4 text-sm text-zinc-500">Cargando…</p>}>
        <SegmentDetail params={params} />
      </Suspense>
    </main>
  );
}

async function SegmentDetail({ params }: { params: Params }) {
  const { id: idRaw } = await params;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const supabase = getSupabase();
  if (!supabase) return <p className="text-red-700">Falta configurar la conexión con la base de datos.</p>;

  const { data: seg, error } = await supabase.from("segment").select("*").eq("segment_id", id).maybeSingle();
  if (error) return <p className="text-red-700">Error: {error.message}</p>;
  if (!seg) notFound();
  const def = seg.definition_json as SegmentDef;

  const [c, m] = await Promise.all([
    supabase.rpc("segment_counts", { def }).single(),
    supabase.rpc("segment_members", { def }).range(0, 199),
  ]);
  if (c.error || m.error) return <p className="text-red-700">Error: {(c.error ?? m.error)?.message}</p>;
  const counts = c.data as Counts;
  const members = (m.data ?? []) as Member[];
  const isJourney = def.kind === "journey";

  return (
    <>
      <div className="mb-1 mt-2 text-xs uppercase tracking-wide text-zinc-500">{isJourney ? "Journey" : "Segmento"} #{id}</div>
      <h1 className="mb-2 text-2xl font-semibold">{seg.name}</h1>
      {seg.description && <p className="mb-6 max-w-3xl text-zinc-700">{seg.description}</p>}

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
        <div className="rounded border border-zinc-200 p-4">
          <div className="text-4xl font-semibold">{counts.audience}</div>
          <div className="text-sm text-zinc-600">personas en la audiencia ahora</div>
          <div className="mt-2 text-sm text-amber-800">
            {counts.excluded_no_consent} cumplen la regla pero no tienen consentimiento o email válido, así que no entran
          </div>
          <a href={`/segmentos/${id}/export`} className="mt-4 inline-block rounded bg-zinc-900 px-4 py-1.5 text-sm text-white">
            Descargar CSV ({counts.audience} filas)
          </a>
          <p className="mt-2 text-xs text-zinc-500">
            El CSV solo lleva lo que necesita una campaña de email: nº de cliente, nombre de pila, email, estilo y rango
            de precio preferidos{isJourney ? " y grupo (envío o control)" : ""}. Ni teléfono, ni ciudad, ni historial de compras.
          </p>
        </div>

        <div className="rounded border border-zinc-200 p-4">
          <h2 className="mb-2 font-medium">La regla</h2>
          <ul className="list-disc pl-5 text-sm text-zinc-700">
            {describe(def).map((d) => <li key={d}>{d}</li>)}
          </ul>
          <p className="mt-3 text-xs text-zinc-500">Guardado el {fdate(seg.created_at)}. Se guarda la definición, no las personas: cada vez que se abre, se recalcula.</p>
        </div>

        {isJourney && (
          <div className="rounded border border-violet-200 bg-violet-50 p-4 text-sm">
            <h2 className="mb-2 font-medium">Especificación del journey</h2>
            <p><strong>Disparador:</strong> {def.trigger}</p>
            <p className="mt-1"><strong>Quién entra:</strong> la regla de la izquierda.</p>
            <p className="mt-1"><strong>Exclusiones:</strong> {def.exclusions}</p>
            <p className="mt-1"><strong>Grupo de control:</strong> {def.control_pct} % fijo, elegido a partir del nº de cliente. Ahora mismo: {counts.control} en control y {counts.treatment} en envío.</p>
            <p className="mt-1"><strong>Cómo sabremos si funciona:</strong> {def.success_metric}</p>
            <p className="mt-2 text-xs text-violet-900">
              Con audiencias tan pequeñas, una sola cohorte no permite sacar conclusiones. El journey se deja
              acumular varios meses de cohortes antes de comparar el grupo de envío con el de control.
            </p>
          </div>
        )}
      </div>

      <h2 className="mb-2 text-lg font-medium">Quién está dentro ahora</h2>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-300 text-left">
              <th className="py-2 pr-3">Nº</th><th className="py-2 pr-3">Nombre</th><th className="py-2 pr-3">Email</th>
              <th className="py-2 pr-3">Etapa</th><th className="py-2 pr-3">Estilo</th>
              <th className="py-2 pr-3 text-right">Compras</th><th className="py-2 pr-3 text-right">Gasto 12 m</th>
              <th className="py-2 pr-3">Última compra</th>{isJourney && <th className="py-2">Grupo</th>}
            </tr>
          </thead>
          <tbody>
            {members.map((r) => (
              <tr key={r.contact_id} className="border-b border-zinc-100">
                <td className="py-2 pr-3 font-mono text-zinc-500">#{r.contact_id}</td>
                <td className="py-2 pr-3"><Link className="text-blue-800 hover:underline" href={`/contactos/${r.contact_id}`}>{r.full_name}</Link></td>
                <td className="py-2 pr-3">{r.email_norm}</td>
                <td className="py-2 pr-3"><StageBadge stage={r.lifecycle_stage} /></td>
                <td className="py-2 pr-3">{r.preferred_style ?? "–"}</td>
                <td className="py-2 pr-3 text-right">{r.purchases_total}</td>
                <td className="py-2 pr-3 text-right">{eur(r.spend_12m_eur)}</td>
                <td className="py-2 pr-3">{fdate(r.last_purchase_on)}</td>
                {isJourney && <td className="py-2">{r.grupo}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
