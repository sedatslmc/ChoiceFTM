import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { Alert } from "@/components/ui/alert";
import { AdminDashboard } from "./admin-dashboard";
import { TeacherDashboard } from "./teacher-dashboard";
import { StudentDashboard } from "./student-dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage({ searchParams }: { searchParams: Promise<{ fehler?: string }> }) {
  const user = await requireUser();
  const { fehler } = await searchParams;
  return (
    <>
      {fehler === "keine-berechtigung" && (
        <Alert tone="error" className="mb-6">
          Du hast keine Berechtigung für die angeforderte Seite.
        </Alert>
      )}
      {user.role === "ADMIN" && <AdminDashboard user={user} />}
      {user.role === "TEACHER" && <TeacherDashboard user={user} />}
      {user.role === "STUDENT" && <StudentDashboard user={user} />}
    </>
  );
}
