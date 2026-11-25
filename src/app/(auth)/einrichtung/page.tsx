import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { env } from "@/lib/env";
import { needsSetup } from "@/lib/setup";
import { SetupForm } from "./setup-form";

export const metadata: Metadata = { title: "Einrichtung" };
export const dynamic = "force-dynamic";

export default async function SetupPage() {
  if (!(await needsSetup())) redirect("/login");
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">ChoiceFTM einrichten</h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">
        Lege das erste Administratorkonto an. Alle weiteren Konten erstellst du danach in der Benutzerverwaltung.
      </p>
      <SetupForm requiresCode={Boolean(env("SETUP_CODE"))} />
    </>
  );
}
