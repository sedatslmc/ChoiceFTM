import "server-only";

import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

export type CertificateSettings = {
  /** Name der Schule im Kopf des Zertifikats */
  schoolName: string;
  /** Ort für „Ort, Datum“ */
  place: string;
  /** Beschriftung unter der Unterschriftslinie */
  signerTitle: string;
  /** Stundenumfang auf dem Zertifikat anzeigen */
  showHours: boolean;
};

export const CERTIFICATE_DEFAULTS: CertificateSettings = { schoolName: "", place: "", signerTitle: "Schulleitung", showHours: true };

export async function getCertificateSettings(): Promise<CertificateSettings> {
  const row = await getDb().query.appSettings.findFirst({ where: eq(schema.appSettings.key, "certificate") });
  return { ...CERTIFICATE_DEFAULTS, ...((row?.value as Partial<CertificateSettings> | undefined) ?? {}) };
}

export async function saveCertificateSettings(value: CertificateSettings) {
  await getDb()
    .insert(schema.appSettings)
    .values({ key: "certificate", value })
    .onConflictDoUpdate({ target: schema.appSettings.key, set: { value, updatedAt: new Date() } });
}
