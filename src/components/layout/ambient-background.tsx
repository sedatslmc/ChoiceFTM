/**
 * Farbiges Umgebungslicht hinter allen Seiten (wie bei SDT OS):
 * drei weiche Farbflächen und ein kaum sichtbares Rauschen, fest im Hintergrund.
 */
export function AmbientBackground() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-background [contain:strict] [transform:translateZ(0)]">
      <div className="absolute -left-[22%] -top-[30%] h-[95vh] w-[80vw] [background:radial-gradient(closest-side,var(--ambient-1),transparent)]" />
      <div className="absolute -right-[20%] top-[8%] h-[90vh] w-[70vw] [background:radial-gradient(closest-side,var(--ambient-2),transparent)]" />
      <div className="absolute bottom-[-38%] left-[15%] h-[85vh] w-[75vw] [background:radial-gradient(closest-side,var(--ambient-3),transparent)]" />
      <div className="absolute inset-0 opacity-[0.025] [background-image:url(&quot;data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E&quot;)]" />
    </div>
  );
}
