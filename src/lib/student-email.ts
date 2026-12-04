/**
 * Schüler registrieren sich selbst mit ihrer Schul-E-Mail-Adresse.
 * Aufbau: vorname.nachname@student.htldornbirn.at
 */
export const STUDENT_EMAIL_DOMAIN = "student.htldornbirn.at";

const PATTERN = new RegExp(`^([a-z0-9-]+)\\.([a-z0-9-]+(?:\\.[a-z0-9-]+)*)@${STUDENT_EMAIL_DOMAIN.replace(/\./g, "\\.")}$`);

export function isStudentEmail(email: string): boolean {
  return PATTERN.test(email.trim().toLowerCase());
}

const capitalize = (part: string) =>
  part
    .split("-")
    .map((w) => (w ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join("-");

/** "max.muster-mann@…" → { firstName: "Max", lastName: "Muster-Mann" } (oder null, wenn die Adresse nicht passt) */
export function namesFromStudentEmail(email: string): { firstName: string; lastName: string } | null {
  const m = email.trim().toLowerCase().match(PATTERN);
  if (!m) return null;
  return { firstName: capitalize(m[1]!), lastName: m[2]!.split(".").map(capitalize).join(" ") };
}
