import type { Metadata } from "next";
import Link from "next/link";
import { STUDENT_EMAIL_DOMAIN } from "@/lib/student-email";
import { RegisterForm } from "./register-form";

export const metadata: Metadata = { title: "Registrieren" };

export default function RegisterPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Konto erstellen</h1>
      <p className="mt-1 mb-8 text-sm text-muted-foreground">
        Für Schüler: mit deiner Schul-E-Mail-Adresse (…@{STUDENT_EMAIL_DOMAIN}) und einem eigenen Passwort.
      </p>
      <RegisterForm />
      <p className="mt-6 text-center text-sm text-muted-foreground">
        Schon registriert?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Anmelden
        </Link>
      </p>
    </>
  );
}
