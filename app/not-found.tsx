import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-3xl p-8">
      <h1 className="mb-2 text-2xl font-semibold">No existe</h1>
      <p className="text-zinc-700">
        No hay ningún cliente ni segmento con ese número. Si venías de un enlace antiguo de un cliente fusionado, ese
        número seguiría llevando a su ficha actual: este número, en cambio, nunca ha existido.
      </p>
      <Link href="/contactos" className="mt-4 inline-block text-blue-800 underline">Ir a la lista de clientes</Link>
    </main>
  );
}
