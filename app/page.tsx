import Link from "next/link";

const SECTIONS = [
  ["/contactos", "Clientes", "Una ficha por persona real, con sus compras online, en tienda y sus catas en una sola cronología."],
  ["/segmentos", "Segmentos", "Audiencias definidas como reglas, con recuento en vivo, exportación y el journey de segunda compra."],
  ["/calidad", "Calidad de datos", "Seis cifras sobre el estado real de la base: alcanzables, con permiso, duplicados, dormidos…"],
  ["/identidad", "Regla de identidad", "Cómo decide el CRM que dos filas son la misma persona, y cuántas filas resolvió cada pasada."],
  ["/normalizacion", "Normalización", "Qué datos llegaron vacíos o no se pudieron interpretar en cada fuente."],
  ["/catalogo", "Catálogo", "Los vinos que vende la tienda, con su estilo y rango de precio."],
];

export default function Home() {
  return (
    <main className="mx-auto max-w-4xl p-8">
      <h1 className="text-3xl font-semibold">Vinoteca El Sarmiento · CRM</h1>
      <p className="mt-3 max-w-2xl text-zinc-700">
        La vinoteca vende en su tienda de Valencia, en su web y en catas mensuales, y cada vía guardaba a sus
        clientes por su cuenta. Este CRM une las tres fuentes bajo un identificador propio por persona, respeta
        el consentimiento y permite saber quién es cliente de verdad.
      </p>
      <p className="mt-2 text-sm text-zinc-500">Proyecto académico de Data Driven Marketing. Todos los datos son inventados.</p>
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
        {SECTIONS.map(([href, title, text]) => (
          <Link key={href} href={href} className="rounded border border-zinc-200 p-4 hover:border-zinc-400 hover:bg-zinc-50">
            <div className="font-medium text-rose-900">{title} →</div>
            <div className="mt-1 text-sm text-zinc-600">{text}</div>
          </Link>
        ))}
      </div>
    </main>
  );
}
