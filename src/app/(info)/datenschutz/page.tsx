import type { Metadata } from "next";

export const metadata: Metadata = { title: "Datenschutzerklärung" };

export default function PrivacyPage() {
  return (
    <article className="glass prose-info rounded-[26px] p-6 sm:p-8">
      <h1 className="type-title">Datenschutzerklärung</h1>
      <p className="text-muted-foreground">
        Hier steht, welche Daten ChoiceFTM speichert, wozu und welche Rechte du hast (Datenschutz-Grundverordnung, DSGVO).
      </p>

      <h2>Verantwortlich</h2>
      <p>
        Verantwortlich für die Verarbeitung ist die HTL Dornbirn, Höchster Straße 73, 6850 Dornbirn, im Rahmen der
        Organisation der Wahlmodule. Anfragen zum Datenschutz richtest du an die Schulverwaltung.
      </p>

      <h2>Welche Daten wir speichern</h2>
      <ul>
        <li>Konto: Vor- und Nachname, Schul-E-Mail-Adresse, Klasse, Rolle (Schüler, Lehrperson, Administration).</li>
        <li>Passwort: nur als nicht umkehrbarer Hash (PBKDF2), nie im Klartext.</li>
        <li>Wahlmodule: deine Anmeldungen, die erfasste Anwesenheit je Termin und daraus berechnete Stunden.</li>
        <li>Sicherheit: Anzahl fehlgeschlagener Anmeldeversuche und eine zeitweise Sperre nach zu vielen Fehlversuchen.</li>
        <li>Codes zum Zurücksetzen des Passworts per E-Mail: nur als Hash, höchstens 15 Minuten gültig.</li>
      </ul>

      <h2>Zweck und Rechtsgrundlage</h2>
      <p>
        Die Daten dienen ausschließlich der Organisation der Wahlmodule: Anmeldung, Anwesenheit, Stundennachweis und
        Zertifikate. Rechtsgrundlage ist die Erfüllung der schulischen Aufgaben im öffentlichen Interesse
        (Art. 6 Abs. 1 lit. e DSGVO in Verbindung mit dem Schulunterrichtsgesetz). Es gibt keine Werbung, kein Tracking und
        keine Weitergabe an Dritte zu anderen Zwecken.
      </p>

      <h2>Wer die Daten sieht</h2>
      <ul>
        <li>Du siehst deine eigenen Daten.</li>
        <li>Lehrpersonen sehen die Teilnehmer und die Anwesenheit ihrer eigenen Module.</li>
        <li>Die Administration sieht alle Daten, um Wahlmodule zu planen und Nachweise auszustellen.</li>
      </ul>

      <h2>Hosting und Dienstleister</h2>
      <p>
        ChoiceFTM läuft bei Cloudflare (Cloudflare Workers und Datenbank D1, Speicherort der Datenbank in der EU). Für den
        Versand von Codes zum Zurücksetzen des Passworts und von Absagen per E-Mail wird, falls eingerichtet, der Dienst Resend genutzt. Beide verarbeiten die
        Daten nur in unserem Auftrag.
      </p>

      <h2>Cookies</h2>
      <p>
        Es wird nur ein technisch notwendiges Cookie gesetzt, das dich angemeldet hält (höchstens 14 Tage). Ob du das helle
        oder dunkle Design gewählt hast, merkt sich nur dein Browser.
      </p>

      <h2>Speicherdauer</h2>
      <p>
        Die Daten werden gespeichert, solange du die Schule besuchst und die Nachweise benötigt werden. Danach werden
        Konten von der Administration deaktiviert und gelöscht.
      </p>

      <h2>Deine Rechte</h2>
      <p>
        Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Widerspruch. Wende dich
        dafür an die Schulverwaltung. Du kannst dich außerdem bei der Österreichischen Datenschutzbehörde beschweren
        (Barichgasse 40–42, 1030 Wien, www.dsb.gv.at).
      </p>
    </article>
  );
}
