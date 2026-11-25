/** Lesbare Bezeichnungen für Einträge im Änderungsprotokoll. */
const AUDIT_ACTION_LABELS: Record<string, string> = {
  "auth.login": "hat sich angemeldet",
  "auth.logout": "hat sich abgemeldet",
  "auth.passwordReset": "hat ein neues Passwort festgelegt",
  "auth.passwordChanged": "hat das Passwort geändert",
  "auth.passwordResetRequested": "hat einen Passwort-Link angefordert",
  "user.create": "hat ein Konto angelegt",
  "user.update": "hat ein Konto bearbeitet",
  "user.activate": "hat ein Konto aktiviert",
  "user.deactivate": "hat ein Konto deaktiviert",
  "user.passwordLinkSent": "hat einen Passwort-Link versendet",
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}
