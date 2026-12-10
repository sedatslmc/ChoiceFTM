/** Jede neue Seite blendet weich ein (Template wird bei jedem Seitenwechsel neu eingehängt). */
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="animate-page-in">{children}</div>;
}
