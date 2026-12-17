import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { teachersWithoutFirstName } from "@/lib/data";
import { Alert } from "@/components/ui/alert";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { FirstNamesForm } from "../user-form";

export const metadata: Metadata = { title: "Vornamen eintragen" };

/** Vornamen der Lehrpersonen aus der Lehrerliste gesammelt nachtragen (verlinkt aus „Zu erledigen“). */
export default async function FirstNamesPage() {
  await requireUser("ADMIN");
  const missing = await teachersWithoutFirstName();
  return (
    <>
      <PageHeader
        title="Vornamen eintragen"
        description="Ohne Vornamen steht überall „Prof. Nachname“. Leere Felder bleiben unverändert, du kannst also auch nur einige eintragen."
      />
      {missing.length === 0 ? (
        <Alert tone="success">Alle Lehrpersonen haben einen Vornamen.</Alert>
      ) : (
        <Card className="max-w-3xl">
          <CardContent className="pt-6 sm:pt-6">
            <FirstNamesForm teachers={missing} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
