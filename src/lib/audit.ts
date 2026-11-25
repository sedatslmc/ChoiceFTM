import "server-only";

import { headers } from "next/headers";
import { getDb, schema } from "@/db";

type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
};

export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return h.get("cf-connecting-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

/** Protokolliert eine wichtige Änderung. Fehler beim Protokollieren brechen die Aktion nicht ab. */
export async function audit(entry: AuditEntry): Promise<void> {
  try {
    await getDb()
      .insert(schema.auditLogs)
      .values({ ...entry, ipAddress: await clientIp() });
  } catch (error) {
    console.error("[audit] Protokollierung fehlgeschlagen", error);
  }
}
