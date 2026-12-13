export const eur = (n: number | string | null | undefined) =>
  n === null || n === undefined
    ? "–"
    : Number(n).toLocaleString("es-ES", { style: "currency", currency: "EUR" });

export const fdate = (d: string | null | undefined) => {
  if (!d) return "–";
  const [y, m, day] = d.slice(0, 10).split("-");
  return `${day}/${m}/${y}`;
};

export const STAGE_LABEL: Record<string, string> = {
  prospecto: "Prospecto",
  nuevo: "Nuevo",
  recurrente: "Recurrente",
  inactivo: "Inactivo",
};

export const STAGE_STYLE: Record<string, string> = {
  prospecto: "bg-sky-50 text-sky-800 ring-sky-200",
  nuevo: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  recurrente: "bg-violet-50 text-violet-800 ring-violet-200",
  inactivo: "bg-zinc-100 text-zinc-700 ring-zinc-300",
};

export const SOURCE_LABEL: Record<string, string> = {
  web_orders: "Pedidos online",
  pos_tickets: "Tickets de tienda",
  tasting_signups: "Catas",
};

export const METHOD_LABEL: Record<string, string> = {
  p1_email: "Pasada 1 · email",
  p2_phone_or_card: "Pasada 2 · teléfono o tarjeta",
  p3_phone_new_email: "Pasada 3 · teléfono, email nuevo",
  p4_new_with_review: "Pasada 4 · nuevo, a revisión",
  p5_new: "Pasada 5 · nuevo",
};
