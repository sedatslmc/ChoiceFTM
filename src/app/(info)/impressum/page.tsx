import type { Metadata } from "next";
import { CREATORS } from "@/lib/creators";

export const metadata: Metadata = { title: "Impressum" };

export default function ImprintPage() {
  return (
    <article className="glass prose-info rounded-[26px] p-6 sm:p-8">
      <h1 className="type-title">Impressum</h1>
      <p className="text-muted-foreground">Offenlegung gemäß § 25 Mediengesetz und Informationspflicht nach § 5 E-Commerce-Gesetz</p>

      <h2>Medieninhaber und Betreiber</h2>
      <p>
        ChoiceFTM ist ein Schulprojekt an der HTL Dornbirn, entwickelt von {CREATORS.map((c) => c.name).join(", ")}.
      </p>
      <p>
        HTL Dornbirn
        <br />
        Höchster Straße 73
        <br />
        6850 Dornbirn, Österreich
      </p>

      <h2>Zweck</h2>
      <p>Organisation der schulischen Wahlmodule: Modulangebot, Anmeldung, Anwesenheit, Stundennachweise und Zertifikate.</p>

      <h2>Kontakt</h2>
      <p>Bei Fragen zur Plattform wende dich an die Administration der Wahlmodule an deiner Schule.</p>

      <h2>Haftung</h2>
      <p>
        Die Inhalte wurden mit Sorgfalt erstellt. Für die Richtigkeit, Vollständigkeit und Aktualität der von Lehrpersonen
        eingetragenen Modulangaben übernehmen die Entwickler keine Gewähr.
      </p>
    </article>
  );
}
