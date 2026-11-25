import { z } from "zod";
import { ALLOCATION_MODES } from "@/db/schema";
import { checkboxSchema, daySchema, intSchema } from "./common";

export const schoolYearSchema = z
  .object({
    name: z
      .string()
      .trim()
      .regex(/^\d{4}\/\d{2}$/, "Bitte im Format 2026/27 angeben."),
    startDate: daySchema("Startdatum"),
    endDate: daySchema("Enddatum"),
    defaultTargetHours: intSchema("Stundenziel", 1, 1000),
    weeklySupportHours: intSchema("Förderstunde", 0, 10),
    weeklyBlock1Hours: intSchema("Wahlmodulblock 1", 0, 10),
    weeklyBlock2Hours: intSchema("Wahlmodulblock 2", 0, 10),
    supportCountsToTarget: checkboxSchema,
    attendanceGreenMin: intSchema("Grenzwert Grün", 1, 100),
    attendanceYellowMin: intSchema("Grenzwert Gelb", 0, 100),
    attendanceMinSessions: intSchema("Mindestanzahl Termine", 1, 50),
    allocationMode: z.enum(ALLOCATION_MODES),
    waitlistEnabled: checkboxSchema,
    allowSelfWithdrawal: checkboxSchema,
  })
  .superRefine((d, ctx) => {
    if (d.endDate <= d.startDate) ctx.addIssue({ code: "custom", path: ["endDate"], message: "Das Enddatum muss nach dem Startdatum liegen." });
    if (d.attendanceYellowMin >= d.attendanceGreenMin)
      ctx.addIssue({ code: "custom", path: ["attendanceYellowMin"], message: "Gelb muss unter dem Grenzwert für Grün liegen." });
  });

export type SchoolYearInput = z.infer<typeof schoolYearSchema>;

export const hourTargetSchema = z.object({
  targetHours: z
    .string()
    .trim()
    .transform((v) => (v === "" ? null : Number(v)))
    .pipe(z.number().int("Bitte eine ganze Zahl angeben.").min(0).max(1000).nullable()),
  reason: z.string().trim().max(200).optional(),
});
