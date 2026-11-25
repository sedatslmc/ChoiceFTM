import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { Logo } from "@/components/layout/logo";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  if (await getCurrentUser()) redirect("/dashboard");
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.05fr]">
      <div className="flex flex-col px-6 py-8 sm:px-12">
        <Logo />
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10 animate-fade-in">{children}</div>
        <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} ChoiceFTM</p>
      </div>
      <div className="relative hidden overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-700 to-violet-800 lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.18),transparent_45%),radial-gradient(circle_at_80%_80%,rgba(255,255,255,0.12),transparent_40%)]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-white">
          <div className="mb-10 max-w-md rounded-2xl border border-white/15 bg-white/10 p-6 shadow-2xl backdrop-blur-md">
            <p className="text-sm font-medium text-white/80">Jahresziel</p>
            <p className="mt-1 text-4xl font-semibold tabular">
              112 <span className="text-xl font-normal text-white/70">/ 175 h</span>
            </p>
            <div className="mt-4 h-2.5 overflow-hidden rounded-full bg-white/20">
              <div className="h-full w-[64%] rounded-full bg-white" />
            </div>
            <p className="mt-2 text-xs text-white/70">64 % erreicht · noch 63 Stunden</p>
          </div>
          <h2 className="max-w-md text-3xl font-semibold leading-tight tracking-tight">
            Wahlmodule planen, besuchen und dokumentieren – an einem Ort.
          </h2>
          <p className="mt-3 max-w-md text-white/75">
            Module, Anmeldungen, Anwesenheit und Stunden für Administration, Lehrpersonen und Schüler.
          </p>
        </div>
      </div>
    </div>
  );
}
