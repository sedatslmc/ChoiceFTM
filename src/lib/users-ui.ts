import type { UserStatus } from "@prisma/client";

export const STATUS_LABELS: Record<UserStatus, string> = {
  ACTIVE: "Aktiv",
  INACTIVE: "Deaktiviert",
  INVITED: "Eingeladen",
};

export const STATUS_TONES = { ACTIVE: "success", INACTIVE: "neutral", INVITED: "warning" } as const satisfies Record<
  UserStatus,
  "success" | "neutral" | "warning"
>;
