import { Badge } from "@/components/ui/badge";
import { LIGHT_LABELS, REGISTRATION_LABELS, type Light, type RegistrationStatus } from "@/lib/rules";

const LIGHT_TONE = { green: "success", yellow: "warning", red: "danger", neutral: "neutral" } as const;

/** Ampel mit Quote, z. B. "● 85 %" in Grün. */
export function LightBadge({ light, quota }: { light: Light; quota: number | null }) {
  return (
    <Badge tone={LIGHT_TONE[light]} dot title={`Ampel: ${LIGHT_LABELS[light]}`}>
      {quota === null ? "Noch offen" : `${quota} %`}
    </Badge>
  );
}

const REG_TONE = { "not-set": "neutral", upcoming: "warning", open: "success", closed: "outline" } as const;

export function RegistrationBadge({ status }: { status: RegistrationStatus }) {
  return (
    <Badge tone={REG_TONE[status]} dot>
      Anmeldung: {REGISTRATION_LABELS[status]}
    </Badge>
  );
}
