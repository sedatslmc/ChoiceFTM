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
  "schoolYear.create": "hat ein Schuljahr angelegt",
  "schoolYear.update": "hat ein Schuljahr bearbeitet",
  "schoolYear.active": "hat ein Schuljahr aktiviert",
  "schoolYear.inactive": "hat ein Schuljahr deaktiviert",
  "schoolYear.archived": "hat ein Schuljahr archiviert",
  "hourTarget.set": "hat ein Stundenziel festgelegt",
  "hourTarget.reset": "hat ein Stundenziel zurückgesetzt",
  "provider.create": "hat einen Anbieter angelegt",
  "provider.update": "hat einen Anbieter bearbeitet",
  "provider.delete": "hat einen Anbieter gelöscht",
  "category.create": "hat eine Kategorie angelegt",
  "category.delete": "hat eine Kategorie gelöscht",
  "module.create": "hat ein Modul angelegt",
  "module.update": "hat ein Modul bearbeitet",
  "module.delete": "hat ein Modul gelöscht",
  "session.create": "hat einen Termin hinzugefügt",
  "session.cancel": "hat einen Termin abgesagt",
  "session.restore": "hat einen Termin wieder aufgenommen",
  "session.delete": "hat einen Termin gelöscht",
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}
