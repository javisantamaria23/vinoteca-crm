import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getSupabase } from "@/lib/supabase";
import { eur, fdate, METHOD_LABEL, SOURCE_LABEL } from "@/lib/format";
import { ConsentBadge, StageBadge } from "@/components/badges";

type Params = Promise<{ id: string }>;

export default function ContactPage({ params }: { params: Params }) {
  return (
    <main className="mx-auto max-w-6xl p-8">
      <Link href="/contactos" className="text-sm text-zinc-500 hover:underline">← Clientes</Link>
      <Suspense fallback={<p className="mt-4 text-sm text-zinc-500">Cargando…</p>}>
        <ContactDetail params={params} />
      </Suspense>
    </main>
  );
}

type Interaction = {
  interaction_id: number;
  occurred_at: string;
  type: string;
  purchase_ref: string | null;
  product_sku: string | null;
  qty: number | null;
  amount_eur: number | null;
  channel: string;
  source_name: string;
  product: { name: string; wine_style: string } | null;
};

type Link_ = {
  link_id: number;
  source_name: string;
  source_row_id: number;
  match_method: string;
  match_score: number;
  flagged: boolean;
  flag_reason: string | null;
};

// Campos de identificación de cada fuente, tal como se llaman allí
const RAW_FIELDS: Record<string, [string, string][]> = {
  web_orders: [["customer_name", "nombre"], ["customer_email", "email"], ["phone", "teléfono"]],
  pos_tickets: [["loyalty_card", "tarjeta"], ["phone", "teléfono"]],
  tasting_signups: [["full_name", "nombre"], ["email", "email"], ["mobile", "móvil"]],
};

const TYPE_LABEL: Record<string, string> = {
  compra_online: "Compra online",
  compra_tienda: "Compra en tienda",
  inscripcion_cata: "Se inscribe a una cata",
  asistencia_cata: "Asiste a una cata",
};

async function ContactDetail({ params }: { params: Params }) {
  const { id: idRaw } = await params;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || id <= 0) notFound();

  const supabase = getSupabase();
  if (!supabase) return <p className="text-red-700">Falta configurar la conexión con la base de datos.</p>;

  const { data: base, error: baseErr } = await supabase
    .from("contact").select("contact_id, merged_into").eq("contact_id", id).maybeSingle();
  if (baseErr) return <p className="text-red-700">Error: {baseErr.message}</p>;
  if (!base) notFound();

  // Un identificador "muerto" sigue funcionando: lleva al superviviente.
  if (base.merged_into) {
    return (
      <div className="mt-6 rounded border border-amber-300 bg-amber-50 p-6">
        <h1 className="mb-2 text-xl font-semibold">Cliente #{id} fusionado</h1>
        <p className="text-sm">
          Este número se descubrió que era la misma persona que otro cliente y se fusionó. No se ha borrado:
          todo lo que apuntaba a #{id} sigue llevando a su ficha actual.
        </p>
        <Link href={`/contactos/${base.merged_into}`} className="mt-3 inline-block font-medium text-blue-800 underline">
          Ir al cliente #{base.merged_into} →
        </Link>
      </div>
    );
  }

  const [m, ids, inter, links, consents, merged, reviews] = await Promise.all([
    supabase.from("v_contact_metrics").select("*").eq("contact_id", id).single(),
    supabase.from("contact_identifier").select("id_type, id_value_norm, source_name").eq("contact_id", id).order("id_type"),
    supabase.from("interaction").select("*, product(name, wine_style)").eq("contact_id", id).order("occurred_at", { ascending: false }),
    supabase.from("contact_source_link").select("*").eq("contact_id", id).order("source_name").order("source_row_id"),
    supabase.from("consent_event").select("*").eq("contact_id", id).order("captured_at", { ascending: false }),
    supabase.from("contact_merge_log").select("loser_id, reason, source_name, source_row_id").eq("survivor_id", id),
    supabase.from("identity_review_queue").select("*").or(`new_contact_id.eq.${id},candidate_contact_id.eq.${id}`),
  ]);
  const err = m.error ?? ids.error ?? inter.error ?? links.error ?? consents.error ?? merged.error ?? reviews.error;
  if (err) return <p className="text-red-700">Error: {err.message}</p>;

  const c = m.data;
  const linkRows = (links.data ?? []) as Link_[];

  // Filas de origen tal como llegaron
  const bySource = (s: string) => linkRows.filter((l) => l.source_name === s).map((l) => l.source_row_id);
  const [web, pos, tas] = await Promise.all([
    bySource("web_orders").length
      ? supabase.from("source_web_orders").select("*").in("raw_id", bySource("web_orders"))
      : Promise.resolve({ data: [] as Record<string, string>[], error: null }),
    bySource("pos_tickets").length
      ? supabase.from("source_pos_tickets").select("*").in("raw_id", bySource("pos_tickets"))
      : Promise.resolve({ data: [] as Record<string, string>[], error: null }),
    bySource("tasting_signups").length
      ? supabase.from("source_tasting_signups").select("*").in("raw_id", bySource("tasting_signups"))
      : Promise.resolve({ data: [] as Record<string, string>[], error: null }),
  ]);
  const raw = new Map<string, Record<string, string>>();
  for (const [s, res] of [["web_orders", web], ["pos_tickets", pos], ["tasting_signups", tas]] as const)
    for (const r of (res.data ?? []) as Record<string, string>[]) raw.set(`${s}:${r.raw_id}`, r);

  // Cronología: las líneas de una misma compra se agrupan
  type Event = { key: string; date: string; type: string; source: string; ref: string | null; lines: Interaction[]; total: number };
  const events: Event[] = [];
  for (const i of (inter.data ?? []) as Interaction[]) {
    const key = `${i.type}:${i.purchase_ref}:${i.occurred_at}`;
    let e = events.find((x) => x.key === key);
    if (!e) {
      e = { key, date: i.occurred_at, type: i.type, source: i.source_name, ref: i.purchase_ref, lines: [], total: 0 };
      events.push(e);
    }
    e.lines.push(i);
    e.total += Number(i.amount_eur ?? 0);
  }

  return (
    <>
      <div className="mb-6 mt-2 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold">
          {c.full_name || <span className="italic text-zinc-500">Sin nombre</span>}
        </h1>
        <span className="font-mono text-zinc-500">#{id}</span>
        <StageBadge stage={c.lifecycle_stage} />
        <ConsentBadge consent={c.consent_email} hasEmail={!!c.email_norm} />
        {c.needs_repermission && (
          <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-800 ring-1 ring-amber-200">Consentimiento de hace más de 2 años</span>
        )}
      </div>

      <div className="mb-8 grid grid-cols-1 gap-6 md:grid-cols-3">
        <section className="rounded border border-zinc-200 p-4">
          <h2 className="mb-2 font-medium">Datos</h2>
          <dl className="space-y-1 text-sm">
            <Item k="Email principal" v={c.email_norm} />
            <Item k="Teléfono principal" v={c.phone_norm} />
            <Item k="Ciudad" v={c.city} />
            <Item k="Primer contacto" v={fdate(events.length ? events[events.length - 1].date : null)} hint="la interacción más antigua de cualquier fuente" />
          </dl>
          <h3 className="mb-1 mt-4 text-sm font-medium">Todas sus claves de identificación</h3>
          <ul className="text-sm">
            {(ids.data ?? []).map((x) => (
              <li key={`${x.id_type}:${x.id_value_norm}`} className="flex justify-between gap-2">
                <span className="text-zinc-500">{x.id_type === "loyalty_card" ? "tarjeta" : x.id_type === "phone" ? "teléfono" : "email"}</span>
                <span className="font-mono text-xs">{x.id_value_norm}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="rounded border border-zinc-200 p-4">
          <h2 className="mb-2 font-medium">Calculado a partir de sus datos</h2>
          <dl className="space-y-1 text-sm">
            <Item k="Compras (total / 12 meses)" v={`${c.purchases_total} / ${c.purchases_12m}`} />
            <Item k="Gasto total" v={eur(c.spend_total_eur)} />
            <Item k="Gasto últimos 12 meses" v={eur(c.spend_12m_eur)} />
            <Item k="Decil de valor (12 meses)" v={c.value_decile ? `${c.value_decile} de 10` : "–"} />
            <Item k="Primera / última compra" v={`${fdate(c.first_purchase_on)} / ${fdate(c.last_purchase_on)}`} />
            <Item k="Días desde la última compra" v={c.days_since_last_purchase ?? "–"} />
            <Item k="Estilo preferido" v={c.preferred_style} />
            <Item k="Rango de precio preferido" v={c.preferred_price_band ? `${c.preferred_price_band} €` : null} />
            <Item k="Canales de compra" v={c.channels_used} />
            <Item k="Catas (inscrito / asistió)" v={`${c.tasting_signups} / ${c.tastings_attended}`} />
          </dl>
        </section>

        <section className="rounded border border-zinc-200 p-4">
          <h2 className="mb-2 font-medium">Consentimiento</h2>
          {(consents.data ?? []).length === 0 ? (
            <p className="text-sm text-zinc-600">
              Nunca ha marcado la casilla de comunicaciones. <strong>No entra en ningún segmento de email.</strong>
            </p>
          ) : (
            <ul className="space-y-1 text-sm">
              {(consents.data ?? []).map((e) => (
                <li key={e.consent_event_id}>
                  {e.granted ? "✓ Acepta" : "✕ Retira"} email · {fdate(e.captured_at)} ·{" "}
                  <span className="text-zinc-500">{SOURCE_LABEL[e.source_name]}</span>
                </li>
              ))}
            </ul>
          )}
          {(merged.data ?? []).length > 0 && (
            <>
              <h3 className="mb-1 mt-4 text-sm font-medium">Números absorbidos en esta ficha</h3>
              <ul className="text-sm">
                {(merged.data ?? []).map((x) => (
                  <li key={x.loser_id}>#{x.loser_id}: <span className="text-zinc-600">{x.reason}</span></li>
                ))}
              </ul>
            </>
          )}
          {(reviews.data ?? []).length > 0 && (
            <>
              <h3 className="mb-1 mt-4 text-sm font-medium">Pendiente de revisión</h3>
              <ul className="text-sm">
                {(reviews.data ?? []).map((r) => {
                  const other = r.new_contact_id === id ? r.candidate_contact_id : r.new_contact_id;
                  return (
                    <li key={r.review_id}>
                      ¿Es la misma persona que <Link className="text-blue-800 underline" href={`/contactos/${other}`}>#{other}</Link>?{" "}
                      <span className="text-zinc-600">({r.reason}). No se ha fusionado.</span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      </div>

      <section className="mb-10">
        <h2 className="mb-2 text-lg font-medium">Cronología ({events.length} hechos, de todas las fuentes)</h2>
        <div className="overflow-x-auto"><table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-zinc-300 text-left">
              <th className="py-2 pr-3">Fecha</th><th className="py-2 pr-3">Qué</th>
              <th className="py-2 pr-3">Detalle</th><th className="py-2 pr-3">Fuente</th>
              <th className="py-2 text-right">Importe</th>
            </tr>
          </thead>
          <tbody>
            {events.map((e) => (
              <tr key={e.key} className="border-b border-zinc-100 align-top">
                <td className="py-2 pr-3 whitespace-nowrap">{fdate(e.date)}</td>
                <td className="py-2 pr-3">{TYPE_LABEL[e.type] ?? e.type}</td>
                <td className="py-2 pr-3">
                  {e.type.startsWith("compra") ? (
                    <>
                      <span className="font-mono text-xs text-zinc-500">{e.ref}</span>
                      <ul>
                        {e.lines.map((l) => (
                          <li key={l.interaction_id}>{l.qty} × {l.product?.name ?? l.product_sku} <span className="text-zinc-500">({l.product?.wine_style})</span></li>
                        ))}
                      </ul>
                    </>
                  ) : (
                    <span className="font-mono text-xs text-zinc-500">{e.ref}</span>
                  )}
                </td>
                <td className="py-2 pr-3">{SOURCE_LABEL[e.source]}</td>
                <td className="py-2 text-right">{e.type.startsWith("compra") ? eur(e.total) : ""}</td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </section>

      <section>
        <h2 className="mb-1 text-lg font-medium">Filas de origen unidas en esta persona ({linkRows.length})</h2>
        <p className="mb-2 text-sm text-zinc-600">
          Tal como llegaron, sin limpiar, y la regla que decidió que eran esta persona.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="border-b border-zinc-300 text-left">
                <th className="py-2 pr-3">Fuente</th><th className="py-2 pr-3">Documento</th>
                <th className="py-2 pr-3">Lo que llegó (∅ = vacío)</th>
                <th className="py-2 pr-3">Regla</th><th className="py-2">Aviso</th>
              </tr>
            </thead>
            <tbody>
              {linkRows.map((l) => {
                const r = raw.get(`${l.source_name}:${l.source_row_id}`) ?? {};
                const doc = r.order_id ?? r.ticket_id ?? r.signup_id;
                const line = r.line_no ? ` · línea ${r.line_no}` : "";
                const cols = RAW_FIELDS[l.source_name] ?? [];
                const fields = cols
                  .map(([col, label]) => `${label}: ${r[col] === null || r[col] === undefined || r[col] === "" ? "∅" : `“${r[col]}”`}`)
                  .join(" · ");
                return (
                  <tr key={l.link_id} className="border-b border-zinc-100 align-top">
                    <td className="py-1.5 pr-3">{SOURCE_LABEL[l.source_name]}</td>
                    <td className="py-1.5 pr-3 font-mono">{doc}{line}</td>
                    <td className="py-1.5 pr-3 font-mono">{fields}</td>
                    <td className="py-1.5 pr-3">{METHOD_LABEL[l.match_method] ?? l.match_method}</td>
                    <td className="py-1.5 text-amber-800">{l.flagged ? `⚑ ${l.flag_reason}` : ""}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

function Item({ k, v, hint }: { k: string; v: string | number | null | undefined; hint?: string }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-zinc-500" title={hint}>{k}</dt>
      <dd className="text-right">{v === null || v === undefined || v === "" ? "–" : v}</dd>
    </div>
  );
}
