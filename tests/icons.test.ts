import { describe, expect, it } from "vitest";
import { DEFAULT_CATEGORY_ICONS, ICON_NAMES, isIconName, moduleIcon, suggestIcon } from "@/lib/icons";
import { readFileSync } from "node:fs";

describe("Icons", () => {
  it("schlägt passende Icons zum Titel vor", () => {
    expect(suggestIcon("Nachhilfe Mathematik")).toBe("calculator");
    expect(suggestIcon("Erste-Hilfe-Kurs (16 h)")).toBe("ambulance");
    expect(suggestIcon("Fußball-AG")).toBe("goal");
    expect(suggestIcon("Schultheater")).toBe("drama");
    expect(suggestIcon("Robotik und Programmieren")).toBe("bot");
    expect(suggestIcon("Nachhilfe")).toBe("graduation-cap");
    expect(suggestIcon("Xyz")).toBeNull();
  });

  it("eigenes Icon vor Titel vor Kategorie", () => {
    expect(moduleIcon({ title: "Schulchor", icon: "piano", categoryIcon: "palette", color: "pink" })).toEqual({ icon: "piano", color: "pink" });
    expect(moduleIcon({ title: "Schulchor", icon: null, categoryIcon: "palette", color: "pink" }).icon).toBe("mic");
    expect(moduleIcon({ title: "Xyz", icon: "gibtsnicht", categoryIcon: "palette", color: null })).toEqual({ icon: "palette", color: "slate" });
  });

  it("Migration nutzt nur bekannte Icons", () => {
    const sql = readFileSync("drizzle/0012_icons.sql", "utf8");
    for (const [, icon] of sql.matchAll(/`icon` = '([^']+)'/g)) expect(isIconName(icon)).toBe(true);
    for (const v of Object.values(DEFAULT_CATEGORY_ICONS)) expect(ICON_NAMES).toContain(v.icon);
  });
});
