import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/layout/logo";
import { SiteFooter } from "@/components/layout/site-footer";

/** Öffentliche Infoseiten (Über, Datenschutz, Impressum): auch ohne Anmeldung erreichbar. */
export default function InfoLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-3xl flex-col px-4 py-6 sm:px-6">
      <header className="flex items-center justify-between">
        <Link href="/dashboard" aria-label="Zur Startseite">
          <Logo />
        </Link>
        <Link href="/dashboard" className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" /> Zurück zur App
        </Link>
      </header>
      <main className="flex-1 py-8 animate-page-in">{children}</main>
      <SiteFooter />
    </div>
  );
}
