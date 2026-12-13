import { redirect } from "next/navigation";
import { Suspense } from "react";
import { getSupabase } from "@/lib/supabase";
import { AutoSubmitForm } from "@/components/AutoSubmit";
import { CHANNELS, Counts, defFromSearchParams, describe, NUMERIC_FIELDS, STAGES, STYLES } from "@/lib/segments";

type SP = Promise<{ [k: string]: string | string[] | undefined }>;

async function saveSegment(formData: FormData) {
  "use server";
  const supabase = getSupabase();
  if (!supabase) throw new Error("Sin conexión con la base de datos");
  const name = String(formData.get("name") ?? "").slice(0, 80);
  const description = String(formData.get("description") ?? "").slice(0, 500);
  let def: unknown;
  try {
    def = JSON.parse(String(formData.get("definition") ?? "{}"));
  } catch {
    throw new Error("Definición no válida");
  }
  // La base de datos vuelve a validar la definición: solo acepta criterios conocidos.
  const { data, error } = await supabase.rpc("save_segment", { p_name: name, p_description: description, p_definition: def });
  if (error) throw new Error(error.message);
  redirect(`/segmentos/${data}`);
}

export default function NuevoSegmentoPage({ searchParams }: { searchParams: SP }) {
  return (
    <main className="mx-auto max-w-6xl p-8">
      <h1 className="mb-1 text-2xl font-semibold">Nuevo segmento</h1>
      <p className="mb-6 max-w-3xl text-sm text-zinc-600">
        Marca los criterios y el recuento se recalcula al momento. Todos los criterios se combinan con &quot;y&quot;.
        El consentimiento no aparece como opción porque no se puede desactivar: va siempre dentro de la consulta.
      </p>
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando…</p>}>
        <Builder searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function Builder({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const def = defFromSearchParams(sp);
  const supabase = getSupabase();
  if (!supabase) return <p className="text-red-700">Falta configurar la conexión con la base de datos.</p>;
  const { data, error } = await supabase.rpc("segment_counts", { def }).single();
  const counts = data as Counts | null;
  const has = (k: string, v: string) => {
    const x = sp[k];
    return Array.isArray(x) ? x.includes(v) : x === v;
  };
  const val = (k: string) => {
    const x = sp[k];
    return (Array.isArray(x) ? x[0] : x) ?? "";
  };

  return (
    <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
      <AutoSubmitForm className="space-y-5 lg:col-span-2">
        <Group title="Etapa del cliente" name="stages" options={STAGES} has={has} />
        <Group title="Canal de compra" name="channels" options={CHANNELS} has={has} />
        <Group title="Estilo de vino preferido" name="styles" options={STYLES} has={has} />
        <fieldset className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {NUMERIC_FIELDS.map(([k, label, hint]) => (
            <label key={k} className="flex flex-col text-sm">
              <span className="mb-1 text-zinc-700">{label}</span>
              <input type="number" min={0} name={k} defaultValue={val(k)} placeholder={hint} className="rounded border border-zinc-300 px-3 py-1.5" />
            </label>
          ))}
        </fieldset>
        <noscript><button className="rounded bg-zinc-900 px-4 py-1.5 text-sm text-white">Calcular</button></noscript>
      </AutoSubmitForm>

      <aside className="space-y-4">
        <div className="rounded border border-zinc-200 p-4">
          {error ? (
            <p className="text-sm text-red-700">Error: {error.message}</p>
          ) : (
            <>
              <div className="text-4xl font-semibold">{counts?.audience ?? 0}</div>
              <div className="text-sm text-zinc-600">personas en la audiencia ahora</div>
              <div className="mt-2 text-sm text-amber-800">
                {counts?.excluded_no_consent ?? 0} cumplen la regla pero se quedan fuera por no tener consentimiento o email válido
              </div>
            </>
          )}
          <ul className="mt-3 list-disc pl-5 text-xs text-zinc-600">
            {describe(def).map((d) => <li key={d}>{d}</li>)}
          </ul>
        </div>

        <form action={saveSegment} className="space-y-2 rounded border border-zinc-200 p-4">
          <div className="font-medium">Guardar la regla</div>
          <input type="hidden" name="definition" value={JSON.stringify(def)} />
          <input name="name" required maxLength={80} placeholder="Nombre del segmento" className="w-full rounded border border-zinc-300 px-3 py-1.5 text-sm" />
          <textarea name="description" maxLength={500} placeholder="Para qué sirve (opcional)" className="w-full rounded border border-zinc-300 px-3 py-1.5 text-sm" />
          <button className="rounded bg-rose-900 px-4 py-1.5 text-sm text-white">Guardar segmento</button>
          <p className="text-xs text-zinc-500">Se guarda la definición, no la lista: al reabrirlo se recalcula.</p>
        </form>
      </aside>
    </div>
  );
}

function Group({ title, name, options, has }: { title: string; name: string; options: string[]; has: (k: string, v: string) => boolean }) {
  return (
    <fieldset>
      <legend className="mb-1 text-sm font-medium text-zinc-700">{title} <span className="font-normal text-zinc-500">(ninguno = todos)</span></legend>
      <div className="flex flex-wrap gap-3">
        {options.map((o) => (
          <label key={o} className="flex items-center gap-1.5 rounded border border-zinc-200 px-2 py-1 text-sm">
            <input type="checkbox" name={name} value={o} defaultChecked={has(name, o)} />
            {o}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
