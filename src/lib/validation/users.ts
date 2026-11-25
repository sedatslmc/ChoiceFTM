import { z } from "zod";
import { emailSchema, nameSchema, passwordSchema } from "./common";

const optionalPassword = z
  .string()
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))
  .pipe(passwordSchema.optional());

export const userFormSchema = z
  .object({
    firstName: nameSchema("Vorname"),
    lastName: nameSchema("Nachname"),
    email: emailSchema,
    role: z.enum(["ADMIN", "TEACHER", "STUDENT"], { message: "Bitte eine Rolle wählen." }),
    status: z.enum(["ACTIVE", "INACTIVE", "INVITED"]).default("ACTIVE"),
    className: z.string().trim().max(20, "Klasse ist zu lang.").optional(),
    isExternal: z
      .union([z.literal("on"), z.literal("true"), z.literal("")])
      .optional()
      .transform((v) => v === "on" || v === "true"),
    providerId: z.string().trim().optional().transform((v) => (v ? v : undefined)),
    phone: z.string().trim().max(40).optional().transform((v) => (v ? v : undefined)),
    password: optionalPassword,
  })
  .superRefine((data, ctx) => {
    if (data.role === "STUDENT" && !data.className) {
      ctx.addIssue({ code: "custom", path: ["className"], message: "Für Schüler ist eine Klasse erforderlich." });
    }
  });

export type UserFormInput = z.infer<typeof userFormSchema>;
