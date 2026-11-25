export const MODULE_STATUS_LABELS = {
  DRAFT: "Entwurf",
  OPEN: "Anmeldung offen",
  CLOSED: "Anmeldung geschlossen",
  INACTIVE: "Inaktiv",
} as const;

export const MODULE_STATUS_TONES = {
  DRAFT: "warning",
  OPEN: "success",
  CLOSED: "primary",
  INACTIVE: "neutral",
} as const;

export const MODULE_KIND_LABELS = {
  ELECTIVE: "Wahlmodul",
  SUPPORT: "Förderangebot",
  OTHER: "Weiteres anrechenbares Angebot",
} as const;

export const MODULE_BLOCK_LABELS = {
  BLOCK_1: "Wahlmodulblock 1",
  BLOCK_2: "Wahlmodulblock 2",
  SUPPORT: "Förderstunde",
  NONE: "Ohne festen Block",
} as const;
