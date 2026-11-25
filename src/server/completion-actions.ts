"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { audit } from "@/lib/audit";
import { assertPermission } from "@/lib/auth/session";
import type { CompletionStatus } from "@/lib/completion-rules";
import { moduleCompletionRows, saveCompletions } from "@/lib/services/completions";
import { getManageableModule } from "@/lib/services/modules";
import { saveCertificateSettings } from "@/lib/services/settings";
import { formValues, toFieldErrors, type ActionState } from "@/lib/validation/common";
import { handleAuthError } from "./action-utils";

const STATUSES = ["OPEN", "PASSED", "FAILED"] as const;

function revalidate(moduleId: string) {
  revalidatePath(`/module/${moduleId}`, "layout");
  revalidatePath("/admin/zertifikate");
  revalidatePath("/schueler/zertifikate");
  revalidatePath("/auswertungen");
}

/** Abschluss eines einzelnen Schülers setzen (Lehrperson des Moduls oder Administration). */
export async function setCompletionAction(moduleId: string, studentId: string, status: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("attendance.recordOwn");
  } catch (e) {
    return handleAuthError(e);
  }
  if (!(STATUSES as readonly string[]).includes(status)) return { message: "Ungültiger Status." };
  const mod = await getManageableModule(moduleId, actor);
  if (!mod) return { message: "Modul nicht gefunden oder keine Berechtigung." };
  const rows = await moduleCompletionRows(moduleId, mod.successMinAttendance);
  if (!rows.some((r) => r.id === studentId)) return { message: "Schüler ist nicht in diesem Modul." };
  await saveCompletions(moduleId, actor.id, [{ studentId, status: status as CompletionStatus }]);
  await audit({ actorId: actor.id, action: "completion.set", entityType: "Module", entityId: moduleId, metadata: { studentId, status } });
  revalidate(moduleId);
  return { ok: true, message: "Abschluss gespeichert." };
}

/** Vorschläge aus der Anwesenheit für alle noch offenen Schüler übernehmen. */
export async function applySuggestionsAction(moduleId: string): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("attendance.recordOwn");
  } catch (e) {
    return handleAuthError(e);
  }
  const mod = await getManageableModule(moduleId, actor);
  if (!mod) return { message: "Modul nicht gefunden oder keine Berechtigung." };
  const rows = await moduleCompletionRows(moduleId, mod.successMinAttendance);
  const entries = rows.filter((r) => !r.confirmed && r.suggestion !== "OPEN").map((r) => ({ studentId: r.id, status: r.suggestion }));
  if (entries.length === 0) return { message: "Keine Vorschläge zum Übernehmen. Erst wenn alle Termine erfasst sind, entsteht ein Vorschlag." };
  await saveCompletions(moduleId, actor.id, entries);
  const passed = entries.filter((x) => x.status === "PASSED").length;
  await audit({ actorId: actor.id, action: "completion.apply", entityType: "Module", entityId: moduleId, metadata: { total: entries.length, passed } });
  revalidate(moduleId);
  return { ok: true, message: `${entries.length} Abschlüsse gespeichert, davon ${passed} erfolgreich mit Zertifikat.` };
}

const settingsSchema = z.object({
  schoolName: z.string().trim().max(120, "Höchstens 120 Zeichen."),
  place: z.string().trim().max(80, "Höchstens 80 Zeichen."),
  signerTitle: z.string().trim().min(1, "Bitte eine Beschriftung angeben.").max(80, "Höchstens 80 Zeichen."),
  showHours: z.boolean(),
});

export async function saveCertificateSettingsAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  let actor;
  try {
    actor = await assertPermission("settings.manage");
  } catch (e) {
    return handleAuthError(e);
  }
  const parsed = settingsSchema.safeParse({
    schoolName: formData.get("schoolName") ?? "",
    place: formData.get("place") ?? "",
    signerTitle: formData.get("signerTitle") ?? "",
    showHours: formData.get("showHours") === "on",
  });
  if (!parsed.success) return { errors: toFieldErrors(parsed.error), values: formValues(formData) };
  await saveCertificateSettings(parsed.data);
  await audit({ actorId: actor.id, action: "settings.certificate", entityType: "AppSetting", entityId: "certificate" });
  revalidatePath("/admin/einstellungen");
  return { ok: true, message: "Zertifikatseinstellungen gespeichert." };
}
