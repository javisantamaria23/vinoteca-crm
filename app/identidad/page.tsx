import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";

type Stat = { step: string; sort_order: number; documents: number; source_rows: number; description: string };
type Evaluation = {
  contactos_crm: number;
  personas_reales_identificables: number;
  contactos_que_mezclan_personas: number;
  personas_repartidas_en_varios_contactos: number;
  personas_resueltas_perfectas: number;
};

const PASSES = [
  ["1", "Mismo email normalizado", "Alta", "Se fusiona automáticamente"],
  ["2", "La fila no trae email, pero su teléfono o su tarjeta de socio ya existen", "Alta", "Se fusiona automáticamente"],
  ["3", "Trae un email nuevo, pero su teléfono ya es de un contacto", "Media", "Se fusiona y se añade el email; se marca si el contacto ya tenía otro email"],
  ["4", "Mismo nombre y misma ciudad, sin email ni teléfono en común", "Baja", "NO se fusiona: contacto nuevo y el par va a la cola de revisión"],
  ["5", "Nada coincide", "–", "Contacto nuevo"],
];

export default function IdentidadPage() {
  return (
    <main className="mx-auto max-w-4xl p-8">
      <h1 className="mb-2 text-2xl font-semibold">Regla de identidad</h1>
      <p className="mb-4 text-sm text-zinc-600">
        Cómo decide el CRM que dos filas de fuentes distintas son la misma persona. Cada persona recibe un
        identificador propio (<code>contact_id</code>) que no depende de ninguna fuente. Las filas se procesan
        en orden fijo (web, catas, tienda; dentro de cada fuente, por fecha) y cada una se queda en la primera
        pasada que encaja. Un pedido, ticket o inscripción se decide una sola vez para todas sus líneas.
      </p>

      <div className="overflow-x-auto mb-8"><table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-zinc-300 text-left">
            <th className="py-2 pr-3">Pasada</th><th className="py-2 pr-3">Regla</th>
            <th className="py-2 pr-3">Confianza</th><th className="py-2">Acción</th>
          </tr>
        </thead>
        <tbody>
          {PASSES.map(([n, rule, conf, action]) => (
            <tr key={n} className="border-b border-zinc-100 align-top">
              <td className="py-2 pr-3 font-semibold">{n}</td><td className="py-2 pr-3">{rule}</td>
              <td className="py-2 pr-3">{conf}</td><td className="py-2">{action}</td>
            </tr>
          ))}
        </tbody>
      </table></div>

      <ul className="mb-8 list-disc space-y-1 pl-6 text-sm text-zinc-700">
        <li>Si una fila trae el email de un contacto y el teléfono de otro, los dos se fusionan: sobrevive el más antiguo y el otro queda apuntando a él (<code>merged_into</code>). No se borra nada.</li>
        <li>Los tickets sin tarjeta ni teléfono son ventas anónimas: no se atribuyen a nadie.</li>
        <li>Las filas duplicadas exactas se descartan, para no contar dos veces la misma venta.</li>
        <li>No se quitan los &quot;+etiquetas&quot; de los emails: es preferible un duplicado a fusionar a dos personas distintas.</li>
      </ul>

      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando…</p>}>
        <Results />
      </Suspense>
    </main>
  );
}

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)} %` : "–");

async function Results() {
  await connection();
  const supabase = getSupabase();
  if (!supabase) return <p className="text-red-700">Falta configurar la conexión con la base de datos.</p>;

  const [stats, evaluation, review, merges] = await Promise.all([
    supabase.from("resolution_run_stats").select("*").order("sort_order"),
    supabase.from("v_resolution_eval").select("*").single(),
    supabase.from("identity_review_queue").select("review_id", { count: "exact", head: true }),
    supabase.from("contact_merge_log").select("merge_id", { count: "exact", head: true }),
  ]);
  const err = stats.error ?? evaluation.error ?? review.error ?? merges.error;
  if (err) return <p className="text-red-700">Error al leer la base de datos: {err.message}</p>;

  const rows = (stats.data ?? []) as Stat[];
  const totalRows = rows.reduce((a, r) => a + r.source_rows, 0);
  const ev = evaluation.data as Evaluation;

  return (
    <>
      <h2 className="mb-2 text-lg font-medium">Resultado de la última ejecución</h2>
      <p className="mb-3 text-sm text-zinc-600">
        De {totalRows} filas de origen, esto es lo que decidió cada pasada.
      </p>
      <div className="overflow-x-auto mb-8"><table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-zinc-300 text-left">
            <th className="py-2 pr-3">Qué pasó</th>
            <th className="py-2 pr-3 text-right">Documentos</th>
            <th className="py-2 pr-3 text-right">Filas</th>
            <th className="py-2 text-right">% de filas</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.step} className="border-b border-zinc-100">
              <td className="py-2 pr-3">{r.description}</td>
              <td className="py-2 pr-3 text-right">{r.documents || "–"}</td>
              <td className="py-2 pr-3 text-right">{r.source_rows}</td>
              <td className="py-2 text-right">{pct(r.source_rows, totalRows)}</td>
            </tr>
          ))}
        </tbody>
      </table></div>

      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Tile label="Contactos únicos en el CRM" value={ev.contactos_crm} />
        <Tile label="Fusiones entre contactos existentes" value={merges.count ?? 0} />
        <Tile label="Pares en la cola de revisión" value={review.count ?? 0} />
      </div>

      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando la cola de revisión…</p>}>
        <ReviewQueue />
      </Suspense>

      <h2 className="mb-2 text-lg font-medium">Comprobación contra la verdad</h2>
      <p className="mb-3 text-sm text-zinc-600">
        Como los datos son inventados, sabemos qué persona real hay detrás de cada fila. El CRM no usa esa
        información para decidir; solo sirve para medir si ha acertado.
      </p>
      <div className="overflow-x-auto"><table className="w-full border-collapse text-sm">
        <tbody>
          <EvalRow label="Personas reales identificables en los datos" value={ev.personas_reales_identificables} />
          <EvalRow label="Resueltas perfectamente (todas sus filas en un único contacto, sin mezclas)"
            value={`${ev.personas_resueltas_perfectas} (${pct(ev.personas_resueltas_perfectas, ev.personas_reales_identificables)})`} />
          <EvalRow label="Repartidas en más de un contacto (duplicados que el CRM no pudo unir)" value={ev.personas_repartidas_en_varios_contactos} />
          <EvalRow label="Contactos que mezclan a dos personas reales (fusiones erróneas)" value={ev.contactos_que_mezclan_personas} />
        </tbody>
      </table></div>
    </>
  );
}

function Tile({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded border border-zinc-200 p-4">
      <div className="text-2xl font-semibold">{value}</div>
      <div className="text-sm text-zinc-600">{label}</div>
    </div>
  );
}

function EvalRow({ label, value }: { label: string; value: number | string }) {
  return (
    <tr className="border-b border-zinc-100">
      <td className="py-2 pr-3">{label}</td>
      <td className="py-2 text-right font-semibold">{value}</td>
    </tr>
  );
}

type Review = { review_id: number; source_name: string; new_contact_id: number; candidate_contact_id: number; reason: string; status: string };

// La cola de la pasada 4: pares que comparten nombre y ciudad pero nada más. No se fusionan.
async function ReviewQueue() {
  await connection();
  const supabase = getSupabase();
  if (!supabase) return null;
  const { data, error } = await supabase.from("identity_review_queue").select("*").order("review_id");
  if (error) return <p className="text-red-700">Error: {error.message}</p>;
  const reviews = (data ?? []) as Review[];
  const ids = [...new Set(reviews.flatMap((r) => [r.new_contact_id, r.candidate_contact_id]))];
  if (!ids.length) return null;

  const [people, links] = await Promise.all([
    supabase.from("v_contact_metrics").select("contact_id, full_name, city").in("contact_id", ids),
    supabase.from("contact_source_link").select("contact_id, source_name, source_row_id").in("contact_id", ids),
  ]);
  const linkRows = (links.data ?? []) as { contact_id: number; source_name: string; source_row_id: number }[];
  const { data: truth } = await supabase
    .from("eval_ground_truth")
    .select("source_name, raw_id, true_person_id")
    .in("raw_id", [...new Set(linkRows.map((l) => l.source_row_id))]);

  const truthByRow = new Map((truth ?? []).map((t) => [`${t.source_name}:${t.raw_id}`, t.true_person_id as number | null]));
  const realPeople = (cid: number) =>
    new Set(linkRows.filter((l) => l.contact_id === cid).map((l) => truthByRow.get(`${l.source_name}:${l.source_row_id}`)).filter((x) => x != null));
  const name = new Map((people.data ?? []).map((p) => [p.contact_id, `${p.full_name || "sin nombre"}${p.city ? ` (${p.city})` : ""}`]));

  const verdicts = reviews.map((r) => {
    const a = realPeople(r.new_contact_id);
    const b = realPeople(r.candidate_contact_id);
    return [...a].some((x) => b.has(x));
  });
  const same = verdicts.filter(Boolean).length;

  return (
    <section className="mb-8">
      <h2 className="mb-1 text-lg font-medium">Cola de revisión (pasada 4): {reviews.length} pares sin fusionar</h2>
      <p className="mb-3 text-sm text-zinc-600">
        Comparten nombre y ciudad, pero ni email, ni teléfono, ni tarjeta. Una persona debería decidir. Comprobado
        contra la verdad: <strong>solo {same} de {reviews.length} son la misma persona</strong>. Si el CRM los hubiera
        fusionado automáticamente, se habría equivocado {reviews.length - same} veces.
      </p>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-300 text-left">
              <th className="py-2 pr-3">Contacto</th><th className="py-2 pr-3">¿Es el mismo que…?</th>
              <th className="py-2 pr-3">Estado</th><th className="py-2">Según la verdad</th>
            </tr>
          </thead>
          <tbody>
            {reviews.map((r, i) => (
              <tr key={r.review_id} className="border-b border-zinc-100">
                <td className="py-2 pr-3"><Link className="text-blue-800 hover:underline" href={`/contactos/${r.new_contact_id}`}>#{r.new_contact_id}</Link> {name.get(r.new_contact_id)}</td>
                <td className="py-2 pr-3"><Link className="text-blue-800 hover:underline" href={`/contactos/${r.candidate_contact_id}`}>#{r.candidate_contact_id}</Link> {name.get(r.candidate_contact_id)}</td>
                <td className="py-2 pr-3">{r.status}</td>
                <td className={`py-2 ${verdicts[i] ? "text-green-800" : "text-red-800"}`}>{verdicts[i] ? "misma persona" : "personas distintas"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
