import { z } from "zod";
import { PROVIDER_TYPES } from "@/db/schema";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : null));

export const providerSchema = z.object({
  name: z.string().trim().min(1, "Name ist erforderlich.").max(100),
  type: z.enum(PROVIDER_TYPES),
  contactName: optionalText(100),
  contactEmail: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? v.toLowerCase() : null))
    .pipe(z.string().email("Bitte eine gültige E-Mail-Adresse eingeben.").nullable()),
  phone: optionalText(40),
  website: z
    .string()
    .trim()
    .optional()
    .transform((v) => (v ? (/^https?:\/\//.test(v) ? v : `https://${v}`) : null))
    .pipe(z.string().url("Bitte eine gültige Webadresse eingeben.").nullable()),
});

export const CATEGORY_COLORS = ["slate", "sky", "teal", "emerald", "amber", "rose", "violet", "indigo"] as const;

export const categorySchema = z.object({
  name: z.string().trim().min(1, "Name ist erforderlich.").max(60),
  color: z.enum(CATEGORY_COLORS),
});
