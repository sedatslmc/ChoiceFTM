import { describe, expect, it } from "vitest";
import { utcToZoned, zonedToUtc } from "@/lib/time";

/** Referenz: Umrechnung mit Intl (so wie früher in time.ts). */
const reference = new Map<string, Intl.DateTimeFormat>();
function viaIntl(ms: number, timeZone: string) {
  let f = reference.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat("en-CA", {
      timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit",
    });
    reference.set(timeZone, f);
  }
  const parts = f.formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return { day: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

describe("Zeitzonen ohne Intl (Europe/Berlin, Europe/Vienna)", () => {
  it("stimmt jede Viertelstunde rund um alle Zeitumstellungen 2020–2035 mit Intl überein", () => {
    for (let year = 2020; year <= 2035; year++) {
      for (const month of [2, 9]) {
        const start = Date.UTC(year, month, 24);
        for (let ms = start; ms < start + 9 * 86400000; ms += 15 * 60000) {
          expect(utcToZoned(new Date(ms))).toEqual(viaIntl(ms, "Europe/Berlin"));
          expect(utcToZoned(new Date(ms), "Europe/Vienna")).toEqual(viaIntl(ms, "Europe/Vienna"));
        }
      }
    }
  });

  it("stimmt an zufälligen Zeitpunkten überein, auch für andere Zeitzonen", () => {
    for (let i = 0; i < 2000; i++) {
      const ms = Date.UTC(2020, 0, 1) + Math.floor(Math.random() * 16 * 365 * 86400000);
      expect(utcToZoned(new Date(ms))).toEqual(viaIntl(ms, "Europe/Berlin"));
      expect(utcToZoned(new Date(ms), "America/New_York")).toEqual(viaIntl(ms, "America/New_York"));
    }
  });

  it("rechnet Ortszeit hin und zurück", () => {
    for (const [day, time] of [["2026-03-29", "03:30"], ["2026-10-25", "01:30"], ["2026-12-21", "08:00"], ["2027-07-01", "13:45"]] as const) {
      expect(utcToZoned(zonedToUtc(day, time))).toEqual({ day, time });
    }
  });
});
