import { z } from "zod";

export const emailSchema = z
  .string({ required_error: "E-Mail-Adresse ist erforderlich." })
  .trim()
  .toLowerCase()
  .email("Bitte eine gültige E-Mail-Adresse eingeben.")
  .max(254);

export const passwordSchema = z
  .string()
  .min(10, "Das Passwort muss mindestens 10 Zeichen lang sein.")
  .max(128, "Das Passwort darf höchstens 128 Zeichen lang sein.")
  .regex(/[a-zA-ZäöüÄÖÜß]/, "Das Passwort muss mindestens einen Buchstaben enthalten.")
  .regex(/[0-9]/, "Das Passwort muss mindestens eine Ziffer enthalten.");

export const nameSchema = (label: string) =>
  z.string().trim().min(1, `${label} ist erforderlich.`).max(100, `${label} ist zu lang.`);

/** Formularfehler pro Feld für die Anzeige in der Oberfläche. */
export type FieldErrors = Partial<Record<string, string>>;

export function toFieldErrors(error: z.ZodError): FieldErrors {
  const out: FieldErrors = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    out[key] ??= issue.message;
  }
  return out;
}

export type ActionState = {
  ok?: boolean;
  message?: string;
  errors?: FieldErrors;
  /** Einmal anzuzeigender Wert, z. B. ein Einladungslink */
  link?: string;
  /** Eingaben zum Wiederbefüllen des Formulars nach einem Fehler (React setzt Formulare sonst zurück) */
  values?: Record<string, string>;
};

/** Übernimmt Formulareingaben für die erneute Anzeige – Passwörter und interne Felder ausgenommen. */
export function formValues(formData: FormData): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    if (typeof value !== "string" || key.startsWith("$") || /password|confirm|current|token/i.test(key)) continue;
    out[key] = value;
  }
  return out;
}

/** Checkbox aus FormData ("on" bzw. fehlend) → boolean */
export const checkboxSchema = z.preprocess((v) => v === "on" || v === "true" || v === true, z.boolean());

/** Kalendertag im Format YYYY-MM-DD */
export const daySchema = (label: string) =>
  z
    .string({ required_error: `${label} ist erforderlich.` })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${label} ist erforderlich.`);

export const intSchema = (label: string, min: number, max: number) =>
  z.coerce
    .number({ invalid_type_error: `${label} muss eine Zahl sein.` })
    .int(`${label} muss eine ganze Zahl sein.`)
    .min(min, `${label} muss mindestens ${min} sein.`)
    .max(max, `${label} darf höchstens ${max} sein.`);

/** Alle Formularfelder als Objekt (für safeParse), Mehrfachwerte als Array. */
export function formObject(formData: FormData): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of new Set(formData.keys())) {
    if (key.startsWith("$")) continue;
    const all = formData.getAll(key).filter((v): v is string => typeof v === "string");
    out[key] = all.length > 1 ? all : all[0];
  }
  return out;
}
