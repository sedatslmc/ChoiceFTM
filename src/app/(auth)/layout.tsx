import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { Logo } from "@/components/layout/logo";
import { CreditsCard } from "@/components/app/credits";
import { SiteFooter } from "@/components/layout/site-footer";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10 animate-fade-in">
          <div className="glass rounded-[28px] p-6 sm:p-8">{children}</div>
        </div>
        <CreditsCard compact className="mx-auto w-full max-w-sm" />
        <SiteFooter names={false} className="mx-auto w-full max-w-sm pb-0" />
      </div>
      <div className="relative hidden overflow-hidden lg:block">
        <div className="relative flex h-full flex-col justify-end p-12">
          <div className="glass mb-10 max-w-md rounded-[22px] p-6">
            <p className="type-eyebrow text-muted-foreground">Jahresziel</p>
            <p className="tabular mt-1 text-4xl font-semibold tracking-[-0.028em]">
              112 <span className="text-xl font-normal text-muted-foreground">/ 175 h</span>
            </p>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-foreground/[0.08]">
              <div className="h-full w-[64%] rounded-full bg-primary" />
            </div>
            <p className="mt-2 text-xs text-muted-foreground">64 % erreicht · noch 63 Stunden</p>
          </div>
          <h2 className="type-display max-w-md">Wahlmodule planen, besuchen und dokumentieren – an einem Ort.</h2>
          <p className="mt-3 max-w-md text-muted-foreground">
            Module, Anmeldungen, Anwesenheit und Stunden für Administration, Lehrpersonen und Schüler.
          </p>
        </div>
      </div>
    </div>
  );
}
