import { requireUser } from "@/lib/auth/session";
import { liveSessions } from "@/lib/data";
import { AppShell } from "@/components/layout/app-shell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // Lehrpersonen sehen auf jeder Seite einen Hinweis, wenn gerade ein eigener Termin läuft.
  const [live] = user.role === "TEACHER" ? await liveSessions(user.id) : [];
  return (
    <AppShell user={user} live={live ? { title: live.title } : undefined}>
      {children}
    </AppShell>
  );
}
