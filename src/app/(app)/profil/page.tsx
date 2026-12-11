import type { Metadata } from "next";
import { getRealUser, presenterHidden, requireUser } from "@/lib/auth/session";
import { setPresenterAction } from "@/server/presenter-actions";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/auth/permissions";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordForm } from "./password-form";
import { LogOut } from "lucide-react";
import { logoutEverywhereAction } from "@/server/auth-actions";
import { SubmitButton } from "@/components/ui/submit-button";

export const metadata: Metadata = { title: "Mein Profil" };

export default async function ProfilePage() {
  const user = await requireUser();
  const real = await getRealUser();
  const showPresenter = real?.role === "ADMIN" && real.id === user.id;
  const hidden = showPresenter && (await presenterHidden());
  return (
    <>
      <PageHeader title="Mein Profil" description="Deine Kontodaten. Änderungen an Name oder E-Mail nimmt die Administration vor." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Konto</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[8rem_1fr] gap-y-3 text-sm">
              <dt className="text-muted-foreground">Name</dt>
              <dd className="font-medium">
                {user.firstName} {user.lastName}
              </dd>
              <dt className="text-muted-foreground">E-Mail</dt>
              <dd>{user.email}</dd>
              <dt className="text-muted-foreground">Rolle</dt>
              <dd>{ROLE_LABELS[user.role]}</dd>
              {user.className && (
                <>
                  <dt className="text-muted-foreground">Klasse</dt>
                  <dd>{user.className}</dd>
                </>
              )}
            </dl>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Passwort ändern</CardTitle>
            <CardDescription>Danach wirst du auf allen anderen Geräten abgemeldet.</CardDescription>
          </CardHeader>
          <CardContent>
            <PasswordForm />
          </CardContent>
        </Card>
        {showPresenter && (
          <Card>
            <CardHeader>
              <CardTitle>Präsentationsmodus</CardTitle>
              <CardDescription>
                Schmaler Strich am rechten Bildschirmrand: Maus an den Rand oder Alt + P öffnet ein Menü, mit dem du zwischen Admin-,
                Lehrer- und Schüleransicht wechselst und Datum und Uhrzeit vorstellst. Nur für Administratoren, nur in diesem Browser.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form action={setPresenterAction.bind(null, hidden)}>
                <Button type="submit" variant={hidden ? "primary" : "secondary"}>
                  {hidden ? "Präsentationsmodus einschalten" : "Präsentationsmodus ausschalten"}
                </Button>
              </form>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader>
            <CardTitle>Auf allen Geräten abmelden</CardTitle>
            <CardDescription>Zum Beispiel, wenn du dich an einem fremden Computer nicht abgemeldet hast. Danach meldest du dich neu an.</CardDescription>
          </CardHeader>
          <CardContent>
            <form action={logoutEverywhereAction}>
              <SubmitButton variant="secondary" pendingText="Abmelden …">
                <LogOut /> Überall abmelden
              </SubmitButton>
            </form>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
