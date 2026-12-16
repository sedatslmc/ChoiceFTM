import { describe, expect, it } from "vitest";
import { DEFAULT_SUBJECTS, generateTimetables, teachersNeeded, UNITS } from "@/lib/demo-timetable";

const classes = ["3a", "3b", "3c", "3d", "3e", "4a", "4b", "4c", "4d", "4e", "5a", "5b", "5c", "5d", "5e"];
const teachers = Array.from({ length: teachersNeeded(classes.length) }, (_, i) => `t${i}`);
const plan = generateTimetables(classes, teachers);
const units = (l: { startsAt: string; endsAt: string }) => UNITS.filter(([a, b]) => a >= l.startsAt && b <= l.endsAt).length;

describe("Demo-Stundenpläne", () => {
  it("geben jeder Klasse alle Wochenstunden", () => {
    const total = DEFAULT_SUBJECTS.reduce((s, x) => s + x.hours, 0);
    for (const c of classes) expect(plan.filter((l) => l.className === c).reduce((s, l) => s + units(l), 0)).toBe(total);
  });

  it("setzen keine Lehrperson und keine Klasse doppelt ein", () => {
    const seen = new Set<string>();
    for (const l of plan)
      for (const [a, b] of UNITS.filter(([a, b]) => a >= l.startsAt && b <= l.endsAt)) {
        for (const key of [`T${l.teacherId}:${l.weekday}:${a}-${b}`, `K${l.className}:${l.weekday}:${a}-${b}`]) {
          expect(seen.has(key), key).toBe(false);
          seen.add(key);
        }
      }
  });

  it("lassen den Freitagnachmittag frei und sind für jede Klasse anders", () => {
    expect(plan.filter((l) => l.weekday === 4).every((l) => l.endsAt <= "12:20")).toBe(true);
    expect(plan.some((l) => l.weekday > 4)).toBe(false);
    const signature = (c: string) => plan.filter((l) => l.className === c).map((l) => `${l.weekday}${l.startsAt}${l.subject}`).join();
    expect(new Set(classes.map(signature)).size).toBe(classes.length);
  });

  it("verteilen die Lehrpersonen gleichmäßig", () => {
    const load = new Map<string, number>();
    for (const l of plan) load.set(l.teacherId, (load.get(l.teacherId) ?? 0) + units(l));
    expect(Math.max(...load.values())).toBeLessThanOrEqual(26);
  });
});
