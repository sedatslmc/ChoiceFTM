/**
 * Wird beim Seitenwechsel sofort angezeigt, während der Server die neue Seite lädt.
 * So reagiert jeder Klick ohne Verzögerung.
 */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Seite wird geladen" className="animate-[fade-in_0.2s_ease-out_0.08s_both]">
      <div className="mb-6 space-y-2">
        <div className="h-3 w-32 rounded-full bg-foreground/[0.07] animate-pulse" />
        <div className="h-8 w-64 rounded-full bg-foreground/[0.08] animate-pulse" />
      </div>
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="glass h-24 rounded-2xl animate-pulse" />
        ))}
      </div>
      <div className="glass h-72 rounded-2xl animate-pulse" />
    </div>
  );
}
