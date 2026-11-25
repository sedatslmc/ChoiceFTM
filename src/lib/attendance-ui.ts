export const ATTENDANCE_LABELS = { PRESENT: "Anwesend", ABSENT: "Abwesend", EXCUSED: "Entschuldigt" } as const;
export const ATTENDANCE_SHORT = { PRESENT: "A", ABSENT: "F", EXCUSED: "E" } as const;

export const LIGHT_LABELS = { GREEN: "Grün", YELLOW: "Gelb", RED: "Rot", GREY: "Noch offen" } as const;
/** Farbklassen für den Ampelpunkt */
export const LIGHT_DOT = {
  GREEN: "bg-success",
  YELLOW: "bg-warning",
  RED: "bg-danger",
  GREY: "bg-muted-foreground/40",
} as const;
export const LIGHT_TONES = { GREEN: "success", YELLOW: "warning", RED: "danger", GREY: "neutral" } as const;
