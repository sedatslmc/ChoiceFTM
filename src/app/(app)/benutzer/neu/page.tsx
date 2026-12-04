import type { Metadata } from "next";
import { requireUser } from "@/lib/auth/session";
import { registrationClasses } from "@/lib/data";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { ImportForm, UserForm } from "../user-form";

export const metadata: Metadata = { title: "Benutzer anlegen" };

export default async function NewUserPage() {
  await requireUser("ADMIN");
  const classes = await registrationClasses();
  return (
    <>
      <PageHeader title="Benutzer anlegen" />
      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Einzeln</CardTitle>
          </CardHeader>
          <CardContent>
            <UserForm classes={classes} />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Mehrere Schüler auf einmal</CardTitle>
            <CardDescription>Vorhandene E-Mail-Adressen werden übersprungen.</CardDescription>
          </CardHeader>
          <CardContent>
            <ImportForm />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
