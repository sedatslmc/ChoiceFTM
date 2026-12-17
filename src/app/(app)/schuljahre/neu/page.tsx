import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { parseClasses, standardClasses } from "@/lib/classes";
import { getYears } from "@/lib/data";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { YearForm } from "../year-form";
import { officialSchoolYear, schoolYearOf } from "@/lib/school-calendar";
import { schoolToday } from "@/lib/clock";

export const metadata: Metadata = { title: "Neues Schuljahr" };

export default async function NewYearPage() {
  await requireUser("ADMIN");
  // Vorschlag: dieselben Klassen wie im letzten Schuljahr, sonst 3a–5e
  const last = parseClasses((await getYears())[0]?.classes);
  const defaultClasses = (last.length ? last : standardClasses()).join("\n");
  // Vorschlag laut Bildungsministerium: das laufende Schuljahr, nach Schulschluss das nächste
  const today = await schoolToday();
  let first = schoolYearOf(today);
  const names = new Set((await getYears()).map((y) => y.name));
  const label = (y: number) => `${y}/${String(y + 1).slice(2)}`;
  if (officialSchoolYear(first).end < today) first += 1;
  while (names.has(label(first))) first += 1;
  const o = officialSchoolYear(first);
  const official = { name: label(first), startDate: o.start, endDate: o.end, semester2Start: o.sem2Start };
  return (
    <>
      <PageHeader title="Neues Schuljahr" />
      <Card className="max-w-3xl">
        <CardContent className="pt-6 sm:pt-6">
          <YearForm defaultClasses={defaultClasses} official={official} />
        </CardContent>
      </Card>
    </>
  );
}
