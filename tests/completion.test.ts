import { describe, expect, it } from "vitest";
import { certificateSerial, suggestCompletion } from "@/lib/completion-rules";
import { toCsv } from "@/lib/csv";

describe("suggestCompletion", () => {
  const base = { minAttendance: 80, sessionsTotal: 10, sessionsRecorded: 10 };
  it("bleibt offen, solange Termine fehlen", () => {
    expect(suggestCompletion({ ...base, quota: 100, sessionsRecorded: 9 })).toBe("OPEN");
    expect(suggestCompletion({ ...base, quota: 100, sessionsTotal: 0, sessionsRecorded: 0 })).toBe("OPEN");
  });
  it("entscheidet nach dem Erfolgskriterium", () => {
    expect(suggestCompletion({ ...base, quota: 80 })).toBe("PASSED");
    expect(suggestCompletion({ ...base, quota: 79 })).toBe("FAILED");
  });
  it("ohne bewertbare Termine (nur entschuldigt) offen", () => {
    expect(suggestCompletion({ ...base, quota: null })).toBe("OPEN");
  });
});

describe("certificateSerial", () => {
  it("erzeugt das Format FTM-Jahr-Code", () => {
    expect(certificateSerial(2026, new Uint8Array([0, 1, 2, 3, 31, 32]))).toBe("FTM-2026-2345Z2");
  });
});

describe("toCsv", () => {
  it("nutzt Semikolon, BOM, CRLF und Anführungszeichen", () => {
    const out = toCsv(["Name", "Stunden"], [["Huber; Lena", 12.5], ['Sag "Hallo"', null]]);
    expect(out.startsWith("﻿")).toBe(true);
    expect(out).toBe('﻿Name;Stunden\r\n"Huber; Lena";12,5\r\n"Sag ""Hallo""";\r\n');
  });
  it("entschärft Formeln", () => {
    expect(toCsv(["x"], [["=SUM(A1)"], ["-5"]])).toBe("﻿x\r\n'=SUM(A1)\r\n'-5\r\n");
  });
});
