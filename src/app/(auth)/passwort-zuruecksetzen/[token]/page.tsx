import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { hashToken } from "@/lib/auth/tokens";
import { Alert } from "@/components/ui/alert";
import { ResetForm } from "./reset-form";

export const metadata: Metadata = { title: "Passwort festlegen" };

export default async function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const record = await db.verificationToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { type: true, usedAt: true, expiresAt: true, user: { select: { firstName: true, status: true } } },
  });
  const valid =
    record && !record.usedAt && record.expiresAt > new Date() && record.type !== "EMAIL_VERIFICATION" && record.user.status !== "INACTIVE";

  if (!valid) {
    return (
      <>
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">Link ungültig</h1>
        <Alert tone="error">Dieser Link ist ungültig oder abgelaufen.</Alert>
        <Link href="/passwort-vergessen" className="mt-6 inline-block text-sm font-medium text-primary hover:underline">
          Neuen Link anfordern
        </Link>
      </>
    );
  }

  const invitation = record.type === "INVITATION";
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">
        {invitation ? `Willkommen, ${record.user.firstName}!` : "Neues Passwort festlegen"}
      </h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">
        {invitation ? "Lege ein Passwort fest, um dein Konto zu aktivieren." : "Wähle ein neues, sicheres Passwort."}
      </p>
      <ResetForm token={token} />
    </>
  );
}
