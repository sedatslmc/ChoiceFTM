import { describe, expect, it } from "vitest";
import { allocateByArrival, initialEnrollmentStatus, overlaps, phaseState } from "@/lib/registration-rules";

const d = (s: string) => new Date(s);

describe("phaseState", () => {
  const phase = { opensAt: d("2026-09-01T08:00:00Z"), closesAt: d("2026-09-10T20:00:00Z"), status: "PLANNED" };
  it("ist vor Beginn geplant", () => expect(phaseState(phase, d("2026-08-31T00:00:00Z").getTime())).toBe("PLANNED"));
  it("ist im Zeitraum offen", () => expect(phaseState(phase, d("2026-09-05T00:00:00Z").getTime())).toBe("OPEN"));
  it("ist nach Ende geschlossen", () => expect(phaseState(phase, d("2026-09-10T20:00:00Z").getTime())).toBe("CLOSED"));
  it("ist vorzeitig geschlossen", () => expect(phaseState({ ...phase, status: "CLOSED" }, d("2026-09-05T00:00:00Z").getTime())).toBe("CLOSED"));
});

describe("initialEnrollmentStatus", () => {
  const base = { mode: "FIRST_COME_FIRST_SERVED" as const, maxParticipants: 2, waitlistEnabled: true };
  it("teilt bei freiem Platz zu", () => expect(initialEnrollmentStatus({ ...base, assigned: 1 })).toBe("ASSIGNED"));
  it("setzt bei voller Kapazität auf die Warteliste", () => expect(initialEnrollmentStatus({ ...base, assigned: 2 })).toBe("WAITLISTED"));
  it("lehnt ohne Warteliste ab", () => expect(initialEnrollmentStatus({ ...base, assigned: 2, waitlistEnabled: false })).toBeNull());
  it("speichert im Admin-Modus nur die Anmeldung", () => expect(initialEnrollmentStatus({ ...base, mode: "ADMIN_ONLY", assigned: 5 })).toBe("REGISTERED"));
});

describe("allocateByArrival", () => {
  const p = (id: string, t: string) => ({ id, registeredAt: d(t) });
  const pending = [p("c", "2026-09-01T10:02:00Z"), p("a", "2026-09-01T10:00:00Z"), p("b", "2026-09-01T10:01:00Z")];
  it("vergibt Plätze nach Anmeldezeit", () => {
    const r = allocateByArrival(pending, 2, true);
    expect(r.assign.map((x) => x.id)).toEqual(["a", "b"]);
    expect(r.waitlist.map((x) => x.id)).toEqual(["c"]);
  });
  it("lehnt ohne Warteliste ab", () => {
    const r = allocateByArrival(pending, 1, false);
    expect(r.assign.map((x) => x.id)).toEqual(["a"]);
    expect(r.reject.map((x) => x.id)).toEqual(["b", "c"]);
  });
  it("behandelt negative freie Plätze (Überbuchung) als null", () => expect(allocateByArrival(pending, -1, true).assign).toEqual([]));
});

describe("overlaps", () => {
  it("erkennt Überschneidung", () => expect(overlaps({ start: 0, end: 10 }, { start: 5, end: 15 })).toBe(true));
  it("direkt anschließende Termine überschneiden sich nicht", () => expect(overlaps({ start: 0, end: 10 }, { start: 10, end: 20 })).toBe(false));
});
