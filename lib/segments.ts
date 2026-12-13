// Definición de un segmento: una regla, nunca una lista de personas.
export type SegmentDef = {
  kind?: "segmento" | "journey";
  stages?: string[];
  channels?: string[];
  styles?: string[];
  min_days_since_last_purchase?: number;
  max_days_since_last_purchase?: number;
  min_days_since_first_purchase?: number;
  max_days_since_first_purchase?: number;
  min_purchases_total?: number;
  max_purchases_total?: number;
  min_spend_12m?: number;
  min_value_decile?: number;
  min_tastings_attended?: number;
  control_pct?: number;
  experiment?: string;
  trigger?: string;
  exclusions?: string;
  success_metric?: string;
};

export type Counts = { audience: number; excluded_no_consent: number; control: number; treatment: number };

export const STAGES = ["prospecto", "nuevo", "recurrente", "inactivo"];
export const CHANNELS = ["online", "tienda", "ambos"];
export const STYLES = ["tinto", "blanco", "rosado", "espumoso", "generoso"];

export const NUMERIC_FIELDS: [keyof SegmentDef, string, string][] = [
  ["min_days_since_last_purchase", "Última compra hace al menos (días)", "p. ej. 270 = inactivos"],
  ["max_days_since_last_purchase", "Última compra hace como mucho (días)", "p. ej. 90"],
  ["min_purchases_total", "Compras totales, mínimo", "p. ej. 2"],
  ["min_spend_12m", "Gasto en 12 meses, mínimo (€)", "p. ej. 100"],
  ["min_value_decile", "Decil de valor, mínimo (1 a 10)", "10 = el 10 % que más gasta"],
  ["min_tastings_attended", "Catas a las que ha asistido, mínimo", "p. ej. 1"],
];

type SP = { [k: string]: string | string[] | undefined };
const list = (v: string | string[] | undefined, allowed: string[]) =>
  (Array.isArray(v) ? v : v ? [v] : []).filter((x) => allowed.includes(x));

// Lee los criterios del formulario (parámetros de la URL) y construye la definición
export function defFromSearchParams(sp: SP): SegmentDef {
  const def: SegmentDef = { kind: "segmento" };
  const stages = list(sp.stages, STAGES);
  const channels = list(sp.channels, CHANNELS);
  const styles = list(sp.styles, STYLES);
  if (stages.length) def.stages = stages;
  if (channels.length) def.channels = channels;
  if (styles.length) def.styles = styles;
  for (const [k] of NUMERIC_FIELDS) {
    const raw = sp[k];
    const v = Array.isArray(raw) ? raw[0] : raw;
    if (v !== undefined && v !== "" && !Number.isNaN(Number(v)) && Number(v) >= 0) {
      (def as Record<string, unknown>)[k] = Number(v);
    }
  }
  return def;
}

// La regla en lenguaje normal, para enseñarla en pantalla
export function describe(def: SegmentDef): string[] {
  const out: string[] = [];
  if (def.stages?.length) out.push(`Etapa: ${def.stages.join(" o ")}`);
  if (def.channels?.length) out.push(`Compra por: ${def.channels.join(" o ")}`);
  if (def.styles?.length) out.push(`Estilo preferido: ${def.styles.join(" o ")}`);
  if (def.min_days_since_last_purchase != null) out.push(`Última compra hace ${def.min_days_since_last_purchase} días o más`);
  if (def.max_days_since_last_purchase != null) out.push(`Última compra hace ${def.max_days_since_last_purchase} días o menos`);
  if (def.min_days_since_first_purchase != null || def.max_days_since_first_purchase != null)
    out.push(`Primera compra hace entre ${def.min_days_since_first_purchase ?? 0} y ${def.max_days_since_first_purchase ?? "∞"} días`);
  if (def.min_purchases_total != null) out.push(`Al menos ${def.min_purchases_total} compras`);
  if (def.max_purchases_total != null) out.push(`Como mucho ${def.max_purchases_total} compra${def.max_purchases_total === 1 ? "" : "s"}`);
  if (def.min_spend_12m != null) out.push(`Gasto en 12 meses ≥ ${def.min_spend_12m} €`);
  if (def.min_value_decile != null) out.push(`Decil de valor ≥ ${def.min_value_decile}`);
  if (def.min_tastings_attended != null) out.push(`Ha asistido a ${def.min_tastings_attended} cata(s) o más`);
  if (def.control_pct) out.push(`Grupo de control: ${def.control_pct} % fijo`);
  out.push("Siempre: con consentimiento de email y email válido (no se puede quitar)");
  return out;
}
