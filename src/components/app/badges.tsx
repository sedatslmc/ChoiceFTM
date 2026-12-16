import { Badge } from "@/components/ui/badge";
import { lightDescription, REGISTRATION_LABELS, type Light, type RegistrationStatus } from "@/lib/rules";

const LIGHT_TONE = { green: "success", yellow: "warning", red: "danger", neutral: "neutral" } as const;

/**
 * Ampel mit Anwesenheitsquote, z. B. "● 85 % anwesend" in Grün. Die Farbe allein sagt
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

const REG_TONE = { open: "success", upcoming: "warning", closed: "outline", ended: "neutral" } as const;

export function RegistrationBadge({ status }: { status: RegistrationStatus }) {
  return (
    <Badge tone={REG_TONE[status]} dot>
      {REGISTRATION_LABELS[status]}
    </Badge>
  );
}
