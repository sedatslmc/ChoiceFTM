import { BackLink } from "@/components/layout/back-link";

/**
 * Jede neue Seite blendet weich ein (Template wird bei jedem Seitenwechsel neu eingehängt).
 * Oben steht auf Unterseiten der Zurück-Link.
 */
export default function Template({ children }: { children: React.ReactNode }) {
  return (
    <div className="animate-page-in">
      <BackLink />
      {children}
    </div>
  );
}
