import { requireUser } from "@/lib/auth/session";
import { AppShell } from "@/components/layout/app-shell";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return (
    <AppShell user={{ firstName: user.firstName, lastName: user.lastName, email: user.email, role: user.role }}>
      {children}
    </AppShell>
  );
}
