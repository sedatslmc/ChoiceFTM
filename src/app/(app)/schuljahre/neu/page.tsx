import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { Card, CardContent } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { YearForm } from "../year-form";

export const metadata: Metadata = { title: "Neues Schuljahr" };

export default async function NewYearPage() {
  await requireUser("ADMIN");
  return (
    <>
      <PageHeader title="Neues Schuljahr" />
      <Card className="max-w-3xl">
        <CardContent className="pt-6 sm:pt-6">
          <YearForm localTimes={{ start: "", end: "" }} />
        </CardContent>
      </Card>
    </>
  );
}
