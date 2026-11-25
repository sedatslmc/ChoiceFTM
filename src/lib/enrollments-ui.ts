export const ENROLLMENT_STATUS_LABELS = {
  REGISTERED: "Angemeldet",
  ASSIGNED: "Zugeordnet",
  WAITLISTED: "Auf Warteliste",
  NOT_ASSIGNED: "Nicht zugeteilt",
  WITHDRAWN: "Abgemeldet",
} as const;

export const ENROLLMENT_STATUS_TONES = {
  REGISTERED: "primary",
  ASSIGNED: "success",
  WAITLISTED: "warning",
  NOT_ASSIGNED: "danger",
  WITHDRAWN: "neutral",
} as const;

export const PHASE_STATE_LABELS = { PLANNED: "Geplant", OPEN: "Offen", CLOSED: "Geschlossen" } as const;
export const PHASE_STATE_TONES = { PLANNED: "primary", OPEN: "success", CLOSED: "neutral" } as const;

export const ALLOCATION_MODE_LABELS = {
  FIRST_COME_FIRST_SERVED: "First come, first served",
  ADMIN_ONLY: "Zuteilung durch Administration",
} as const;
