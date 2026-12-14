import type { Metadata } from "next";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { Logo } from "@/components/layout/logo";
import { isOpen } from "@/server/guest/world";
import { GuestChooser } from "./guest-chooser";

export const metadata: Metadata = { title: "Ausprobieren" };
export const dynamic = "force-dynamic";

/** Einstieg über den QR-Code der Präsentation: ohne Anmeldung als Lehrperson oder Schüler testen. */
export default async function GuestPage({ searchParams }: { searchParams: Promise<{ beendet?: string }> }) {
  const { beendet } = await searchParams;
  const d1 = getCloudflareContext().env.DEMO_DB;
  const open = d1 ? await isOpen(d1).catch(() => false) : false;
  return (
    <div className="flex min-h-dvh flex-col px-5 py-8">
      <Logo />
      <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-8 animate-fade-in">
        <div className="glass rounded-[28px] p-6 sm:p-8">
          {beendet ? (
            <>
              <h1 className="type-title">Danke fürs Ausprobieren!</h1>
              <p className="mt-2 text-sm text-muted-foreground">Du kannst jederzeit nochmal einsteigen.</p>
            </>
          ) : (
            <>
              <h1 className="type-title">ChoiceFTM ausprobieren</h1>
              <p className="mt-2 text-sm text-muted-foreground">
                Ohne Anmeldung, direkt am Handy. Alles läuft live in einer Testschule: Was du machst, sehen die anderen sofort, echte Daten bleiben
                unberührt.
              </p>
            </>
          )}
          <div className="mt-6">
            {open ? (
              <GuestChooser />
            ) : (
              <p className="rounded-[14px] bg-foreground/[0.05] px-4 py-3 text-sm text-muted-foreground">
                Der Gastzugang ist gerade geschlossen. Er wird während einer Präsentation geöffnet.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
