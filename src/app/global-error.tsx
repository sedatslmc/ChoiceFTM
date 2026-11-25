"use client";

/** Letzte Rückfallebene, falls selbst das Layout nicht geladen werden kann. */
export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="de">
      <body style={{ fontFamily: "system-ui, sans-serif", display: "grid", placeItems: "center", minHeight: "100dvh", margin: 0, padding: 16, textAlign: "center" }}>
        <div>
          <h1 style={{ fontSize: 20 }}>ChoiceFTM ist gerade nicht erreichbar</h1>
          <p style={{ color: "#666" }}>Bitte lade die Seite in einem Moment neu.</p>
          <button onClick={reset} style={{ marginTop: 16, padding: "8px 16px", borderRadius: 8, border: "1px solid #ccc", background: "#fff", cursor: "pointer" }}>
            Neu laden
          </button>
        </div>
      </body>
    </html>
  );
}
