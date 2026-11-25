import type { CompletionStatus } from "./completion-rules";

export const COMPLETION_LABELS: Record<CompletionStatus, string> = {
  OPEN: "Noch offen",
  PASSED: "Erfolgreich teilgenommen",
  FAILED: "Nicht erfolgreich abgeschlossen",
};
export const COMPLETION_SHORT: Record<CompletionStatus, string> = { OPEN: "Offen", PASSED: "Erfolgreich", FAILED: "Nicht erfolgreich" };
export const COMPLETION_TONES = { OPEN: "neutral", PASSED: "success", FAILED: "danger" } as const;
