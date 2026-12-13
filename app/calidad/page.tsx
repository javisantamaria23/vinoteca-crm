import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";

type Metric = { sort_order: number; metric_key: string; label: string; value: number; denominator: number; explanation: string };
type Extra = {
  review_pending: number; flagged_links: number; contact_merges: number; exact_duplicates: number;
  needs_repermission: number; omnichannel: number; no_name: number;
};

const ACTION: Record<string, string> = {
  email_usable: "Pedir el email en la tienda física al dar de alta o usar la tarjeta de socio.",
  consent: "Añadir la casilla de consentimiento en el TPV y en la hoja de la cata, con un motivo claro para aceptarla.",
  duplicates_merged: "Es lo que el CRM aporta desde el primer día: la base real es más pequeña de lo que parecía.",
  unresolved_rows: "Ofrecer algo a cambio de identificarse en caja (puntos, invitación a una cata).",
  stale_24m: "Una campaña de reactivación con fecha de fin; a quien no responda, se le deja de contactar.",
  unreachable: "Son el objetivo de la captura de identidad y de permiso, no de campañas.",
};

export default function CalidadPage() {
  return (
    <main className="mx-auto max-w-6xl p-8">
      <h1 className="mb-1 text-2xl font-semibold">Calidad de los datos</h1>
      <p className="mb-6 max-w-3xl text-sm text-zinc-600">
        Seis cifras calculadas en directo desde la base de datos, cada una con su total para que se pueda leer
        como proporción. El SQL está en <code>supabase/quality.sql</code>.
      </p>
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando…</p>}>
        <Panel />
      </Suspense>
    </main>
  );
}

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1).replace(".", ",")} %` : "–");

async function Panel() {
  await connection();
  const supabase = getSupabase();
  if (!supabase) return <p className="text-red-700">Falta configurar la conexión con la base de datos.</p>;
  const [q, x] = await Promise.all([
    supabase.from("v_data_quality").select("*").order("sort_order"),
    supabase.from("v_data_quality_extra").select("*").single(),
  ]);
  if (q.error || x.error) return <p className="text-red-700">Error: {(q.error ?? x.error)?.message}</p>;
  const metrics = (q.data ?? []) as Metric[];
  const e = x.data as Extra;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {metrics.map((m) => (
          <div key={m.metric_key} className="flex flex-col rounded border border-zinc-200 p-4">
            <div className="text-sm font-medium text-zinc-700">{m.label}</div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-semibold">{m.value}</span>
              <span className="text-zinc-500">de {m.denominator}</span>
              <span className="ml-auto text-xl font-semibold text-rose-900">{pct(m.value, m.denominator)}</span>
            </div>
            <div className="mt-2 h-2 w-full rounded bg-zinc-100">
              <div className="h-2 rounded bg-rose-900" style={{ width: `${Math.min(100, (100 * m.value) / (m.denominator || 1))}%` }} />
            </div>
            <p className="mt-3 text-sm text-zinc-600">{m.explanation}</p>
            <p className="mt-2 text-sm"><span className="font-medium">Qué hacer:</span> {ACTION[m.metric_key]}</p>
          </div>
        ))}
      </div>

      <h2 className="mb-2 mt-10 text-lg font-medium">Indicadores de apoyo</h2>
      <div className="overflow-x-auto"><table className="w-full max-w-2xl border-collapse text-sm">
        <tbody>
          <Row k="Pares pendientes en la cola de revisión (mismo nombre y ciudad, no fusionados)" v={e.review_pending} />
          <Row k="Uniones marcadas para revisar (email compartido, teléfono con otro email…)" v={e.flagged_links} />
          <Row k="Fusiones entre contactos que ya existían" v={e.contact_merges} />
          <Row k="Filas duplicadas exactas descartadas" v={e.exact_duplicates} />
          <Row k="Consentimientos de hace más de 2 años (pedir re-permiso)" v={e.needs_repermission} />
          <Row k="Clientes que compran online y en tienda (identificados en ambos canales)" v={e.omnichannel} />
          <Row k="Clientes sin nombre (solo conocidos por la tarjeta o el teléfono en tienda)" v={e.no_name} />
        </tbody>
      </table></div>
      <p className="mt-4 text-sm text-zinc-600">
        Más detalle en <Link href="/identidad" className="underline">Regla de identidad</Link> y{" "}
        <Link href="/normalizacion" className="underline">Normalización</Link>.
      </p>
    </>
  );
}

function Row({ k, v }: { k: string; v: number }) {
  return (
    <tr className="border-b border-zinc-100">
      <td className="py-2 pr-3">{k}</td>
      <td className="py-2 text-right font-semibold">{v}</td>
    </tr>
  );
}
