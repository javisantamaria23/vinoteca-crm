import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";

type Row = {
  source_name: string;
  field: string;
  total_rows: number;
  empty_raw: number;
  rejected: number;
};

const SOURCE_LABEL: Record<string, string> = {
  web_orders: "Pedidos online",
  pos_tickets: "Tickets de tienda",
  tasting_signups: "Inscripciones a catas",
};

export default function NormalizacionPage() {
  return (
    <main className="mx-auto max-w-4xl p-8">
      <Link href="/" className="text-sm text-zinc-500 hover:underline">
        ← Inicio
      </Link>
      <h1 className="mb-2 mt-2 text-2xl font-semibold">Normalización de las fuentes</h1>
      <p className="mb-6 text-sm text-zinc-600">
        Por cada campo: cuántas filas llegaron vacías y cuántas llegaron rellenas pero no se pudieron
        interpretar, por lo que se descartan en lugar de adivinar. Las fuentes originales no se
        modifican. Se calcula en directo desde la vista <code>v_normalization_report</code>.
      </p>
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando…</p>}>
        <Report />
      </Suspense>
    </main>
  );
}

function pct(n: number, d: number) {
  return d ? `${((100 * n) / d).toFixed(1)} %` : "–";
}

async function Report() {
  await connection();
  const supabase = getSupabase();
  if (!supabase) return <p className="text-red-700">Falta configurar la conexión con la base de datos.</p>;

  const { data, error } = await supabase.from("v_normalization_report").select("*");
  if (error) return <p className="text-red-700">Error al leer la base de datos: {error.message}</p>;

  const rows = (data ?? []) as Row[];
  const sources = [...new Set(rows.map((r) => r.source_name))];

  return (
    <div className="space-y-8">
      {sources.map((s) => {
        const sr = rows.filter((r) => r.source_name === s);
        return (
          <section key={s}>
            <h2 className="mb-2 text-lg font-medium">
              {SOURCE_LABEL[s] ?? s}{" "}
              <span className="text-sm font-normal text-zinc-500">({sr[0]?.total_rows} filas)</span>
            </h2>
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-zinc-300 text-left">
                  <th className="py-2 pr-4">Campo</th>
                  <th className="py-2 pr-4 text-right">Vacíos al llegar</th>
                  <th className="py-2 pr-4 text-right">Descartados (no interpretables)</th>
                  <th className="py-2 text-right">Utilizables</th>
                </tr>
              </thead>
              <tbody>
                {sr.map((r) => {
                  const usable = r.total_rows - r.empty_raw - r.rejected;
                  return (
                    <tr key={r.field} className="border-b border-zinc-100">
                      <td className="py-2 pr-4">{r.field}</td>
                      <td className="py-2 pr-4 text-right">
                        {r.empty_raw} <span className="text-zinc-400">({pct(r.empty_raw, r.total_rows)})</span>
                      </td>
                      <td className={`py-2 pr-4 text-right ${r.rejected ? "font-semibold text-amber-700" : ""}`}>
                        {r.rejected} <span className="font-normal text-zinc-400">({pct(r.rejected, r.total_rows)})</span>
                      </td>
                      <td className="py-2 text-right">
                        {usable} <span className="text-zinc-400">({pct(usable, r.total_rows)})</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </section>
        );
      })}
    </div>
  );
}
