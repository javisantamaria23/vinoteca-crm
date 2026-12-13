import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="text-3xl font-semibold">Vinoteca El Sarmiento · CRM</h1>
      <p className="mt-3 text-zinc-700">
        Una única fuente de verdad para los clientes de la vinoteca: pedidos online, tickets de la
        tienda y catas, unidos bajo un identificador propio por persona.
      </p>
      <p className="mt-2 text-sm text-zinc-500">
        Proyecto académico. Todos los datos son inventados.
      </p>
      <ul className="mt-6 list-disc pl-6">
        <li>
          <Link href="/catalogo" className="text-blue-700 hover:underline">
            Catálogo de vinos
          </Link>{" "}
          (prueba de conexión con la base de datos)
        </li>
        <li>
          <Link href="/normalizacion" className="text-blue-700 hover:underline">
            Normalización de las fuentes
          </Link>{" "}
          (valores vacíos y descartados por campo)
        </li>
        <li>
          <Link href="/identidad" className="text-blue-700 hover:underline">
            Regla de identidad
          </Link>{" "}
          (las 5 pasadas y sus resultados)
        </li>
      </ul>
    </main>
  );
}
