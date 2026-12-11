import type { Metadata } from "next";
import Link from "next/link";
import { VerifyForm } from "./verify-form";

export const metadata: Metadata = { title: "E-Mail bestätigen" };

export default async function VerifyPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email = "" } = await searchParams;
  return (
    <>
      <h1 className="type-title">E-Mail bestätigen</h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">
        Wir haben dir einen sechsstelligen Code{email ? <> an <strong className="text-foreground">{email}</strong></> : null} geschickt. Gib
        ihn hier ein, dann ist dein Konto aktiv.
      </p>
      <VerifyForm email={email} />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Falsche Adresse?{" "}
        <Link href="/registrieren" className="font-medium text-primary hover:underline">
          Neu registrieren
        </Link>
      </p>
    </>
  );
}
