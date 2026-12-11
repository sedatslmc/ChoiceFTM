import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { needsSetup } from "@/lib/setup";
import { Alert } from "@/components/ui/alert";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Anmelden" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; abgemeldet?: string }>;
}) {
  // Frische Installation ohne Konten: zur Ersteinrichtung.
  if (await needsSetup()) redirect("/einrichtung");
  const { next, abgemeldet } = await searchParams;
  return (
    <>
      <h1 className="type-title">Willkommen zurück</h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">Melde dich mit deiner Schul-E-Mail-Adresse an.</p>
      {abgemeldet && (
        <Alert tone="success" className="mb-4">
          Du wurdest auf allen Geräten abgemeldet.
        </Alert>
      )}
      <LoginForm next={next} />
    </>
  );
}
