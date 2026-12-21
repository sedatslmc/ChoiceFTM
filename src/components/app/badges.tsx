import { Badge } from "@/components/ui/badge";
import { LIGHT_RANGES, lightDescription, REGISTRATION_LABELS, type Light, type RegistrationStatus } from "@/lib/rules";

const LIGHT_TONE = { green: "success", yellow: "warning", red: "danger", neutral: "neutral" } as const;
const LIGHT_DOT = { green: "bg-success", yellow: "bg-warning", red: "bg-danger", neutral: "bg-muted-foreground" } as const;

/** Farbpunkt der Anwesenheitsquote (nur Farbe, ohne Farbnamen). */
export function LightDot({ light }: { light: Light }) {
  return <span className={`inline-block size-2 shrink-0 rounded-full ${LIGHT_DOT[light]}`} aria-hidden />;
}

/** Legende: Farbpunkt + Bereich, z. B. "● ab 80 %  ● 60–79 %  ● unter 60 %". */
export function LightLegend({ prefix = "Anwesenheitsquote (besuchte ÷ stattgefundene Stunden):" }: { prefix?: string }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-3 gap-y-1">
      {prefix && <span>{prefix}</span>}
      {(["green", "yellow", "red"] as Light[]).map((l) => (
        <span key={l} className="inline-flex items-center gap-1.5">
          <LightDot light={l} /> {LIGHT_RANGES[l]}
        </span>
      ))}
    </span>
  );
}

/**
 * Anwesenheitsquote als farbiges Badge, z. B. "● 85 % anwesend" in Grün. Die Farbe allein sagt
 * wenig, deshalb steht die Quote immer in Worten dabei; der Tooltip erklärt die Farbe.
 * `short`: nur "85 %", wenn daneben schon "Anwesenheitsquote" steht.
 */
export function LightBadge({ light, quota, label, short }: { light: Light; quota: number | null; label?: string; short?: boolean }) {
  const description = lightDescription(light);
  return (
    <Badge tone={LIGHT_TONE[light]} dot title={description}>
      {label ?? (quota === null ? "noch keine Termine" : short ? `${quota} %` : `${quota} % anwesend`)}
      <span className="sr-only"> ({description})</span>
    </Badge>
  );
}

const REG_TONE = { open: "success", late: "warning", upcoming: "warning", closed: "outline", ended: "neutral" } as const;

export function RegistrationBadge({ status }: { status: RegistrationStatus }) {
  return (
    <Badge tone={REG_TONE[status]} dot>
      {REGISTRATION_LABELS[status]}
    </Badge>
  );
}
