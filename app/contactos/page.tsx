import Link from "next/link";
import { Suspense } from "react";
import { getSupabase } from "@/lib/supabase";
import { eur, fdate } from "@/lib/format";
import { ConsentBadge, StageBadge } from "@/components/badges";

const PAGE_SIZE = 25;
const STAGES = ["prospecto", "nuevo", "recurrente", "inactivo"];

type SP = Promise<{ [k: string]: string | string[] | undefined }>;

type Row = {
  contact_id: number;
  full_name: string;
  email_norm: string | null;
  phone_norm: string | null;
  city: string | null;
  lifecycle_stage: string;
  purchases_total: number;
  spend_total_eur: number;
  last_purchase_on: string | null;
  channels_used: string;
  consent_email: boolean;
  n_sources: number;
  has_flags: boolean;
};

export default function ContactosPage({ searchParams }: { searchParams: SP }) {
  return (
    <main className="mx-auto max-w-6xl p-8">
      <h1 className="mb-1 text-2xl font-semibold">Clientes</h1>
      <p className="mb-6 text-sm text-zinc-600">
        Una fila por persona real, después de unir las tres fuentes. Clientes y prospectos están en la misma
        lista y se distinguen por su etapa.
      </p>
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando…</p>}>
        <ContactList searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

async function ContactList({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const stage = STAGES.includes(one(sp.etapa)) ? one(sp.etapa) : "";
  const page = Math.max(1, parseInt(one(sp.p) || "1", 10) || 1);

  const supabase = getSupabase();
  if (!supabase) return <p className="text-red-700">Falta configurar la conexión con la base de datos.</p>;

  let query = supabase
    .from("v_contact_metrics")
    .select(
      "contact_id, full_name, email_norm, phone_norm, city, lifecycle_stage, purchases_total, spend_total_eur, last_purchase_on, channels_used, consent_email, n_sources, has_flags",
      { count: "exact" },
    )
    .order("contact_id")
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1);

  if (stage) query = query.eq("lifecycle_stage", stage);
  if (q) {
    // quitamos caracteres que romperían el filtro; los teléfonos se buscan solo por cifras
    const safe = q.replace(/[,()%*\\]/g, " ").trim();
    const digits = q.replace(/\D/g, "");
    const plain = safe.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    const parts = [`name_norm.ilike.%${plain}%`, `full_name.ilike.%${safe}%`, `email_norm.ilike.%${safe.toLowerCase()}%`, `city.ilike.%${safe}%`];
    if (digits.length >= 3) parts.push(`phone_norm.ilike.%${digits}%`);
    if (/^\d+$/.test(q) && q.length < 7) parts.push(`contact_id.eq.${q}`);
    query = query.or(parts.join(","));
  }

  const { data, count, error } = await query;
  if (error) return <p className="text-red-700">Error al leer la base de datos: {error.message}</p>;
  const rows = (data ?? []) as Row[];
  const total = count ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const href = (p: number) => {
    const u = new URLSearchParams();
    if (q) u.set("q", q);
    if (stage) u.set("etapa", stage);
    if (p > 1) u.set("p", String(p));
    const s = u.toString();
    return `/contactos${s ? `?${s}` : ""}`;
  };

  return (
    <>
      <form className="mb-4 flex flex-wrap items-end gap-3" action="/contactos">
        <label className="flex flex-col text-sm">
          <span className="mb-1 text-zinc-600">Buscar por nombre, email, teléfono, ciudad o nº de cliente</span>
          <input name="q" defaultValue={q} className="w-80 rounded border border-zinc-300 px-3 py-1.5" placeholder="p. ej. García, 612 345 678…" />
        </label>
        <label className="flex flex-col text-sm">
          <span className="mb-1 text-zinc-600">Etapa</span>
          <select name="etapa" defaultValue={stage} className="rounded border border-zinc-300 px-3 py-1.5">
            <option value="">Todas</option>
            {STAGES.map((s) => (
              <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>
            ))}
          </select>
        </label>
        <button className="rounded bg-zinc-900 px-4 py-1.5 text-sm text-white">Filtrar</button>
        {(q || stage) && <Link href="/contactos" className="text-sm text-zinc-600 underline">Quitar filtros</Link>}
      </form>

      <p className="mb-2 text-sm text-zinc-600">{total} clientes{q || stage ? " con estos filtros" : ""}.</p>

      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-300 text-left">
              <th className="py-2 pr-3">Nº</th>
              <th className="py-2 pr-3">Nombre</th>
              <th className="py-2 pr-3">Email / teléfono</th>
              <th className="py-2 pr-3">Etapa</th>
              <th className="py-2 pr-3">Consentimiento</th>
              <th className="py-2 pr-3 text-right">Compras</th>
              <th className="py-2 pr-3 text-right">Gasto total</th>
              <th className="py-2 pr-3">Última compra</th>
              <th className="py-2">Fuentes</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.contact_id} className="border-b border-zinc-100 align-top hover:bg-zinc-50">
                <td className="py-2 pr-3 font-mono text-zinc-500">
                  <Link href={`/contactos/${r.contact_id}`} className="hover:underline">#{r.contact_id}</Link>
                </td>
                <td className="py-2 pr-3">
                  <Link href={`/contactos/${r.contact_id}`} className="font-medium text-blue-800 hover:underline">
                    {r.full_name || <span className="italic text-zinc-500">Sin nombre (solo tienda)</span>}
                  </Link>
                  {r.city && <div className="text-xs text-zinc-500">{r.city}</div>}
                </td>
                <td className="py-2 pr-3">
                  <div>{r.email_norm ?? <span className="text-zinc-400">sin email</span>}</div>
                  <div className="text-xs text-zinc-500">{r.phone_norm ?? "sin teléfono"}</div>
                </td>
                <td className="py-2 pr-3"><StageBadge stage={r.lifecycle_stage} /></td>
                <td className="py-2 pr-3"><ConsentBadge consent={r.consent_email} hasEmail={!!r.email_norm} /></td>
                <td className="py-2 pr-3 text-right">{r.purchases_total}</td>
                <td className="py-2 pr-3 text-right">{eur(r.spend_total_eur)}</td>
                <td className="py-2 pr-3">{fdate(r.last_purchase_on)}</td>
                <td className="py-2">
                  {r.n_sources}
                  {r.has_flags && <span title="Tiene alguna unión marcada para revisar" className="ml-1">⚑</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-4 flex items-center gap-4 text-sm">
        {page > 1 ? <Link href={href(page - 1)} className="underline">← Anterior</Link> : <span className="text-zinc-300">← Anterior</span>}
        <span>Página {page} de {pages}</span>
        {page < pages ? <Link href={href(page + 1)} className="underline">Siguiente →</Link> : <span className="text-zinc-300">Siguiente →</span>}
      </div>
    </>
  );
}
