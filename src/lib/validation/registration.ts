import { z } from "zod";
import { daySchema } from "./common";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Bitte eine Uhrzeit angeben.");

export const phaseSchema = z
  .object({
    name: z.string().trim().min(2, "Bitte einen Namen angeben.").max(80),
    opensDay: daySchema("Beginn"),
    opensTime: time,
    closesDay: daySchema("Ende"),
    closesTime: time,
  })
  .refine((v) => `${v.closesDay}T${v.closesTime}` > `${v.opensDay}T${v.opensTime}`, {
    path: ["closesDay"],
    message: "Das Ende muss nach dem Beginn liegen.",
  });
