import { z } from "zod";
import { MODULE_BLOCKS, MODULE_KINDS, MODULE_STATUSES, SCHEDULE_TYPES } from "@/db/schema";
import { checkboxSchema, daySchema, intSchema } from "./common";

/** Richtwerte der Spezifikation */
export const PARTICIPANT_DEFAULTS = { min: 6, max: 36, idealMin: 12, idealMax: 18, studentsPerTeacher: 12 } as const;

const decimal = (label: string, min: number, max: number) =>
  z
    .string({ required_error: `${label} ist erforderlich.` })
    .trim()
    .min(1, `${label} ist erforderlich.`)
    .transform((v) => Number(v.replace(",", ".")))
    .pipe(
      z
        .number({ invalid_type_error: `${label} muss eine Zahl sein.` })
        .min(min, `${label} muss mindestens ${String(min).replace(".", ",")} sein.`)
        .max(max, `${label} darf höchstens ${max} sein.`),
    );

const optionalId = z
  .string()
  .optional()
  .transform((v) => (v ? v : null));

export const moduleSchema = z
  .object({
    schoolYearId: z.string().min(1, "Bitte ein Schuljahr wählen."),
    title: z.string().trim().min(3, "Der Titel muss mindestens 3 Zeichen lang sein.").max(120),
    description: z.string().trim().max(5000).default(""),
    categoryId: optionalId,
    providerId: optionalId,
    kind: z.enum(MODULE_KINDS),
    block: z.enum(MODULE_BLOCKS),
    scheduleType: z.enum(SCHEDULE_TYPES),
    startDate: daySchema("Startdatum"),
    endDate: z
      .string()
      .optional()
      .transform((v) => (v ? v : null)),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Bitte eine Uhrzeit angeben."),
    sessionHours: decimal("Dauer pro Termin", 0.25, 12),
    location: z.string().trim().max(200).default(""),
    minParticipants: intSchema("Teilnehmerminimum", 1, 200),
    maxParticipants: intSchema("Teilnehmermaximum", 1, 500),
    minParticipantsException: checkboxSchema,
    contact: z
      .string()
      .trim()
      .max(200)
      .optional()
      .transform((v) => (v ? v : null)),
    cost: z
      .string()
      .trim()
      .optional()
      .transform((v) => (v ? Number(v.replace(",", ".")) : null))
      .pipe(z.number({ invalid_type_error: "Bitte einen Betrag angeben." }).min(0).max(10000).nullable()),
    successMinAttendance: intSchema("Mindestanwesenheit", 0, 100),
    status: z.enum(MODULE_STATUSES).optional(),
    supervisorIds: z
      .union([z.string(), z.array(z.string())])
      .optional()
      .transform((v) => (v === undefined ? [] : Array.isArray(v) ? v : [v]).filter(Boolean)),
    leadSupervisorId: z.string().optional(),
  })
  .superRefine((d, ctx) => {
    const repeating = d.scheduleType === "WEEKLY" || d.scheduleType === "BIWEEKLY" || d.scheduleType === "MONTHLY";
    if (repeating && !d.endDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "Für wiederkehrende Module ist ein Enddatum erforderlich." });
    if (d.endDate && d.endDate < d.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "Das Enddatum darf nicht vor dem Startdatum liegen." });
    if (d.maxParticipants < d.minParticipants)
      ctx.addIssue({ code: "custom", path: ["maxParticipants"], message: "Das Maximum muss mindestens so groß wie das Minimum sein." });
    if (d.minParticipants < PARTICIPANT_DEFAULTS.min && !d.minParticipantsException)
      ctx.addIssue({
        code: "custom",
        path: ["minParticipants"],
        message: `Mindestens ${PARTICIPANT_DEFAULTS.min} Teilnehmer. Ausnahmen kann die Administration zulassen.`,
      });
    if (d.supervisorIds.length === 0) ctx.addIssue({ code: "custom", path: ["supervisorIds"], message: "Bitte mindestens eine betreuende Person wählen." });
  })
  .transform(({ sessionHours, cost, ...d }) => ({
    ...d,
    minutesPerSession: Math.round(sessionHours * 60),
    costCents: cost === null ? null : Math.round(cost * 100),
  }));

export type ModuleInput = z.infer<typeof moduleSchema>;

export const sessionSchema = z.object({
  day: daySchema("Datum"),
  time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Bitte eine Uhrzeit angeben."),
  hours: decimal("Dauer", 0.25, 12),
  location: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => (v ? v : null)),
});
