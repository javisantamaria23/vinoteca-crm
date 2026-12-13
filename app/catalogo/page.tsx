import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { getSupabase } from "@/lib/supabase";

type Product = {
  product_sku: string;
  name: string;
  wine_style: string;
  region: string;
  price_eur: number;
  price_band: string;
};

export default function CatalogoPage() {
  return (
    <Shell>
      <Suspense fallback={<p className="text-sm text-zinc-500">Cargando…</p>}>
        <ProductTable />
      </Suspense>
    </Shell>
  );
}

async function ProductTable() {
  await connection(); // se consulta la base de datos en cada visita, no al compilar

  const supabase = getSupabase();
  if (!supabase) {
    return (
      <>
        <p className="text-red-700">
          Falta configurar la conexión con la base de datos (variables NEXT_PUBLIC_SUPABASE_URL y
          NEXT_PUBLIC_SUPABASE_ANON_KEY).
        </p>
      </>
    );
  }

  const { data, error } = await supabase
    .from("product")
    .select("product_sku, name, wine_style, region, price_eur, price_band")
    .order("product_sku");

  if (error) {
    return (
      <>
        <p className="text-red-700">Error al leer la base de datos: {error.message}</p>
      </>
    );
  }

  const products = (data ?? []) as Product[];

  return (
    <>
      <p className="mb-4 text-sm text-zinc-600">
        {products.length} vinos leídos en directo de la tabla <code>product</code>.
      </p>
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-zinc-300 text-left">
            <th className="py-2 pr-4">SKU</th>
            <th className="py-2 pr-4">Vino</th>
            <th className="py-2 pr-4">Estilo</th>
            <th className="py-2 pr-4">Región</th>
            <th className="py-2 pr-4 text-right">Precio</th>
            <th className="py-2">Rango</th>
          </tr>
        </thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.product_sku} className="border-b border-zinc-100">
              <td className="py-2 pr-4 font-mono">{p.product_sku}</td>
              <td className="py-2 pr-4">{p.name}</td>
              <td className="py-2 pr-4">{p.wine_style}</td>
              <td className="py-2 pr-4">{p.region}</td>
              <td className="py-2 pr-4 text-right">{Number(p.price_eur).toFixed(2)} €</td>
              <td className="py-2">{p.price_band} €</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto max-w-4xl p-8">
      <Link href="/" className="text-sm text-zinc-500 hover:underline">
        ← Inicio
      </Link>
      <h1 className="mb-4 mt-2 text-2xl font-semibold">Catálogo de vinos</h1>
      {children}
    </main>
  );
}
