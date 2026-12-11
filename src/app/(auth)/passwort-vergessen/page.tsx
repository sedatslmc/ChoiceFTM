import type { Metadata } from "next";
import Link from "next/link";
import { mailEnabled } from "@/lib/mail";
import { Alert } from "@/components/ui/alert";
import { RequestForm, ResetForm } from "./reset-forms";

export const metadata: Metadata = { title: "Passwort vergessen" };
export const dynamic = "force-dynamic";

export default async function ForgotPasswordPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  return (
    <>
      <h1 className="type-title">Passwort vergessen</h1>
      {!mailEnabled() ? (
        <Alert tone="info" className="mt-6">
          Wende dich bitte an die Administration. Sie setzt dir ein neues Passwort.
        </Alert>
      ) : email ? (
        <>
          <p className="mt-1 mb-8 text-sm text-muted-foreground">
            Falls es ein Konto für <strong className="text-foreground">{email}</strong> gibt, ist ein Code unterwegs. Gib ihn ein und lege ein
            neues Passwort fest.
          </p>
          <ResetForm email={email} />
        </>
      ) : (
        <>
          <p className="mt-1 mb-8 text-sm text-muted-foreground">Wir schicken dir einen Code an deine Schul-E-Mail-Adresse.</p>
          <RequestForm />
        </>
      )}
      <p className="mt-6 text-center text-sm text-muted-foreground">
        <Link href="/login" className="font-medium text-primary hover:underline">
          Zurück zur Anmeldung
        </Link>
      </p>
    </>
  );
}
