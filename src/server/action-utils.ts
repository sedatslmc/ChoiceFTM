import "server-only";

import { AuthorizationError } from "@/lib/auth/session";
import type { ActionState } from "@/lib/validation/common";

/** Wandelt fehlende Berechtigungen in eine Fehlermeldung für das Formular um. */
export function handleAuthError(error: unknown): ActionState {
  if (error instanceof AuthorizationError) return { message: error.message };
  throw error;
}
