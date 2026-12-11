import type { Metadata } from "next";
import { CreditsCard } from "@/components/app/credits";

export const metadata: Metadata = { title: "Über ChoiceFTM" };

export default function AboutPage() {
  return (
    <div className="space-y-8">
      <div>
        <p className="type-eyebrow text-muted-foreground">Über</p>
        <h1 className="type-display mt-1">ChoiceFTM</h1>
        <p className="mt-3 max-w-xl text-muted-foreground">
          Digitale Verwaltung der Wahlmodule an der HTL Dornbirn: Module anbieten und wählen, Anwesenheit erfassen, Stunden
          verfolgen und Zertifikate ausstellen, für Administration, Lehrpersonen und Schüler an einem Ort.
        </p>
      </div>
      <CreditsCard />
    </div>
  );
}
