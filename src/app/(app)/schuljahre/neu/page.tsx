import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { parseClasses, standardClasses } from "@/lib/classes";
import { getYears } from "@/lib/data";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { YearForm } from "../year-form";

export const metadata: Metadata = { title: "Neues Schuljahr" };

export default async function NewYearPage() {
  await requireUser("ADMIN");
  // Vorschlag: dieselben Klassen wie im letzten Schuljahr, sonst 3a–5e
  const last = parseClasses((await getYears())[0]?.classes);
  const defaultClasses = (last.length ? last : standardClasses()).join("\n");
  return (
    <>
      <PageHeader title="Neues Schuljahr" />
      <Card className="max-w-3xl">
        <CardContent className="pt-6 sm:pt-6">
          <YearForm defaultClasses={defaultClasses} />
        </CardContent>
      </Card>
    </>
  );
}
