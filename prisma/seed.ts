/**
 * Demo- und Testdaten für die Entwicklung.
 * Ausführen mit `npm run db:seed` (wird auch von `prisma migrate reset` aufgerufen).
 *
 * Alle Demo-Konten verwenden das Passwort aus DEMO_PASSWORD.
 */
import { PrismaClient, type Role } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const db = new PrismaClient();
const DEMO_PASSWORD = "ChoiceFTM-Demo1";

const FIRST = ["Lena", "Jonas", "Mia", "Elias", "Emma", "Noah", "Hannah", "Paul", "Lea", "Felix", "Sophie", "David", "Anna", "Luca", "Marie", "Ben", "Laura", "Leon", "Sarah", "Tobias", "Emilia", "Jakob", "Clara", "Samuel", "Nina", "Moritz", "Julia", "Simon", "Valentina", "Maximilian"];
const LAST = ["Huber", "Gruber", "Wagner", "Müller", "Bauer", "Pichler", "Steiner", "Moser", "Mayer", "Hofer", "Leitner", "Berger", "Fuchs", "Eder", "Fischer", "Schmid", "Winkler", "Weber", "Schwarz", "Maier"];
const CLASSES = ["1a", "1b", "2a", "2b", "3a", "3b", "4a", "4b"];

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_DEMO_SEED !== "true") {
    throw new Error("Demo-Seed ist in Produktion deaktiviert (ALLOW_DEMO_SEED=true setzt dies außer Kraft).");
  }

  const passwordHash = await hash(DEMO_PASSWORD, { memoryCost: 19456, timeCost: 2, parallelism: 1, outputLen: 32 });
  const now = new Date();

  const upsertUser = async (email: string, firstName: string, lastName: string, role: Role) =>
    db.user.upsert({
      where: { email },
      update: {},
      create: { email, firstName, lastName, role, passwordHash, status: "ACTIVE", emailVerifiedAt: now },
    });

  // Schuljahr
  await db.schoolYear.upsert({
    where: { name: "2026/27" },
    update: {},
    create: {
      name: "2026/27",
      startDate: new Date("2026-09-07"),
      endDate: new Date("2027-07-02"),
      status: "ACTIVE",
      defaultTargetHours: 175,
    },
  });

  // Kategorien & Anbieter
  const categories = [
    ["Sport", "emerald"], ["Kreativität", "rose"], ["Technik", "sky"], ["Naturwissenschaft", "teal"],
    ["Sprachen", "amber"], ["Soziales", "violet"], ["Lernen & Förderung", "indigo"],
  ] as const;
  for (const [name, color] of categories) {
    await db.moduleCategory.upsert({ where: { name }, update: {}, create: { name, color } });
  }
  await db.provider.upsert({ where: { name: "Schule" }, update: {}, create: { name: "Schule", type: "INTERNAL" } });
  const redCross = await db.provider.upsert({
    where: { name: "Rotes Kreuz" },
    update: {},
    create: { name: "Rotes Kreuz", type: "EXTERNAL", contactEmail: "kurse@rotes-kreuz.example" },
  });

  // Administration & Lehrpersonen
  await upsertUser("admin@choiceftm.local", "Andrea", "Admin", "ADMIN");
  const teachers = [
    ["lehrer@choiceftm.local", "Thomas", "Lehrer"],
    ["k.berger@choiceftm.local", "Katharina", "Berger"],
    ["m.wolf@choiceftm.local", "Martin", "Wolf"],
  ] as const;
  for (const [email, f, l] of teachers) {
    const u = await upsertUser(email, f, l, "TEACHER");
    await db.staffProfile.upsert({ where: { userId: u.id }, update: {}, create: { userId: u.id } });
  }
  const external = await upsertUser("betreuer@choiceftm.local", "Eva", "Extern", "TEACHER");
  await db.staffProfile.upsert({
    where: { userId: external.id },
    update: {},
    create: { userId: external.id, isExternal: true, providerId: redCross.id },
  });

  // Schüler
  const demoStudent = await upsertUser("schueler@choiceftm.local", "Sam", "Schüler", "STUDENT");
  await db.studentProfile.upsert({ where: { userId: demoStudent.id }, update: {}, create: { userId: demoStudent.id, className: "3a" } });

  for (let i = 0; i < 60; i++) {
    const first = FIRST[i % FIRST.length]!;
    const last = LAST[(i * 7) % LAST.length]!;
    const email = `${first}.${last}.${i}`.toLowerCase().replace(/ü/g, "ue").replace(/ö/g, "oe").replace(/ä/g, "ae") + "@schueler.choiceftm.local";
    const u = await upsertUser(email, first, last, "STUDENT");
    await db.studentProfile.upsert({
      where: { userId: u.id },
      update: {},
      create: { userId: u.id, className: CLASSES[i % CLASSES.length]! },
    });
  }

  console.log("Seed abgeschlossen.");
  console.log(`Demo-Konten (Passwort: ${DEMO_PASSWORD}):`);
  console.log("  admin@choiceftm.local     – Administrator");
  console.log("  lehrer@choiceftm.local    – Lehrperson");
  console.log("  betreuer@choiceftm.local  – externer Betreuer");
  console.log("  schueler@choiceftm.local  – Schüler");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
