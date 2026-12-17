import { describe, expect, it } from "vitest";
import { callName, fullName, initials, listName } from "@/lib/utils";

describe("Namen ohne Vornamen (Lehrpersonen aus der Lehrerliste)", () => {
  const ohne = { firstName: "", lastName: "Schmid", shortCode: "SCHT" };
  const mit = { firstName: "Anna", lastName: "Schmid", shortCode: "SCHT" };

  it("spricht genderneutral mit Prof. an", () => {
    expect(fullName(ohne)).toBe("Prof. Schmid");
    expect(callName(ohne)).toBe("Prof. Schmid");
    expect(listName(ohne)).toBe("Schmid (SCHT)");
    expect(initials(ohne)).toBe("SC");
  });

  it("nimmt den Vornamen, sobald er eingetragen ist", () => {
    expect(fullName(mit)).toBe("Anna Schmid");
    expect(callName(mit)).toBe("Anna");
    expect(listName(mit)).toBe("Schmid, Anna (SCHT)");
    expect(initials(mit)).toBe("AS");
    expect(listName({ firstName: "Lena", lastName: "Huber" })).toBe("Huber, Lena");
  });

  it("überspringt Sonderzeichen bei den Initialen", () => {
    expect(initials({ firstName: " ", lastName: "den Hond" })).toBe("DE");
    expect(initials({ firstName: "", lastName: "Übelhör" })).toBe("ÜB");
  });
});
