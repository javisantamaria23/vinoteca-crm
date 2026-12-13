import { STAGE_LABEL, STAGE_STYLE } from "@/lib/format";

export function StageBadge({ stage }: { stage: string }) {
  return (
    <span className={`inline-block rounded px-2 py-0.5 text-xs font-medium ring-1 ${STAGE_STYLE[stage] ?? ""}`}>
      {STAGE_LABEL[stage] ?? stage}
    </span>
  );
}

export function ConsentBadge({ consent, hasEmail }: { consent: boolean; hasEmail: boolean }) {
  if (consent && hasEmail)
    return <span className="inline-block rounded bg-green-50 px-2 py-0.5 text-xs font-medium text-green-800 ring-1 ring-green-200">✓ Email permitido</span>;
  if (consent && !hasEmail)
    return <span className="inline-block rounded bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800 ring-1 ring-amber-200">Consiente, sin email válido</span>;
  return <span className="inline-block rounded bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800 ring-1 ring-red-200">✕ Sin consentimiento</span>;
}
