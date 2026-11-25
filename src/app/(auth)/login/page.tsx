import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { needsSetup } from "@/lib/setup";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "Anmelden" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; passwort?: string }>;
}) {
  // Frische Installation ohne Konten: zur Ersteinrichtung.
  if (await needsSetup()) redirect("/einrichtung");
  const { next, passwort } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Willkommen zurück</h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">Melde dich mit deiner Schul-E-Mail-Adresse an.</p>
      <LoginForm next={next} passwordChanged={passwort === "geaendert"} />
    </>
  );
}
