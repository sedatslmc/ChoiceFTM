import "server-only";

import { headers } from "next/headers";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";

type AuditEntry = {
  actorId: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  metadata?: Prisma.InputJsonValue;
};

/** Protokolliert eine wichtige Änderung. Fehler beim Protokollieren brechen die Aktion nicht ab. */
export async function audit(entry: AuditEntry): Promise<void> {
  try {
    const h = await headers();
    const ipAddress = h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? h.get("x-real-ip") ?? null;
    await db.auditLog.create({ data: { ...entry, ipAddress } });
  } catch (error) {
    console.error("[audit] Protokollierung fehlgeschlagen", error);
  }
}
