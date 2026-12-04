import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { getYears } from "@/lib/data";
import { semester2Start } from "@/lib/rules";
import { formatDate } from "@/lib/utils";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";

export const metadata: Metadata = { title: "Schuljahre" };

export default async function SchoolYearsPage({ searchParams }: { searchParams: Promise<{ willkommen?: string }> }) {
  await requireUser("ADMIN");
  const years = await getYears();
  const { willkommen } = await searchParams;
  return (
    <>
      <PageHeader
        title="Schuljahre"
        description="Stundenziel und Semester je Schuljahr. Vergangene Jahre bleiben als Historie erhalten."
        actions={
          <Link href="/schuljahre/neu" className={buttonVariants()}>
            <Plus /> Neues Schuljahr
          </Link>
        }
      />
      {willkommen && (
        <Alert tone="success" className="mb-6">
          Willkommen! Lege als Nächstes ein Schuljahr an, danach Lehrpersonen, Schüler und Module.
        </Alert>
      )}
      <Card>
        {years.length === 0 ? (
          <EmptyState
            icon={CalendarDays}
            title="Noch kein Schuljahr"
            description="Ein Schuljahr legt das Stundenziel und die beiden Semester fest."
            action={
              <Link href="/schuljahre/neu" className={buttonVariants()}>
                Schuljahr anlegen
              </Link>
            }
          />
        ) : (
          <Table>
            <THead>
              <TR>
                <TH>Name</TH>
                <TH>Zeitraum</TH>
                <TH>Stundenziel</TH>
                <TH>2. Semester ab</TH>
              </TR>
            </THead>
            <TBody>
              {years.map((y) => (
                <TR key={y.id}>
                  <TD>
                    <Link href={`/schuljahre/${y.id}`} className="font-medium hover:text-primary">
                      {y.name}
                    </Link>
                    {y.active && (
                      <Badge tone="primary" className="ml-2">
                        aktiv
                      </Badge>
                    )}
                  </TD>
                  <TD className="text-muted-foreground">
                    {formatDate(y.startDate)} – {formatDate(y.endDate)}
                  </TD>
                  <TD className="tabular">{y.targetHours} h</TD>
                  <TD className="text-muted-foreground">{formatDate(semester2Start(y))}</TD>
                </TR>
              ))}
            </TBody>
          </Table>
        )}
      </Card>
    </>
  );
}
