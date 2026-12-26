import { describe, expect, it } from "vitest";
import { PET_ART, petSvg } from "./art";
import { RARE, ZODIAC, type Stage } from "./garden";
import { SKILLS } from "./run/skills";
import { PET_LINES, SIGN, SPECIES } from "./strings";

const ALL = [...ZODIAC, ...RARE];

describe("pet drawings", () => {
  it.each(ALL)("Given %s, Then every stage is balanced SVG whose ids carry the prefix", (id) => {
    for (const stage of ["egg", "baby", "adult"] as Stage[]) {
      const svg = petSvg(id, stage, "x1", { withSide: true });
      expect(svg).not.toMatch(/undefined|NaN/);
      expect((svg.match(/<g[ >]/g) ?? []).length).toBe((svg.match(/<\/g>/g) ?? []).length);
      for (const [, ref] of svg.matchAll(/url\(#([^)]+)\)/g)) {
        expect(ref.startsWith("x1")).toBe(true);
        expect(svg).toContain(`id="${ref}"`);
      }
      const ids = [...svg.matchAll(/ id="([^"]+)"/g)].map((match) => match[1]);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it("Then every pet has art, a skill, names and lines in both languages", () => {
    expect(ALL.every((id) => PET_ART[id] && SKILLS[id])).toBe(true);
    for (const locale of ["vi", "en"] as const) expect(ALL.every((id) => SPECIES[locale][id].name && SPECIES[locale][id].skill && PET_LINES[locale].slip[id])).toBe(true);
    expect(ZODIAC.every((id) => SIGN[id])).toBe(true);
  });
});
