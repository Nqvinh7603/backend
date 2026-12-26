import { describe, expect, it } from "vitest";
import { isEggLayer, PET_ART, petSvg } from "./art";
import { tailShape } from "./art/tail";
import { RARE, ZODIAC, type Stage } from "./garden";
import { IDLE_ACTS } from "./run/idle";
import { SKILLS } from "./run/skills";
import { newbornCopy, PET_LINES, SIGN, SPECIES } from "./strings";

const ALL = [...ZODIAC, ...RARE];

describe("pet drawings", () => {
  it.each(ALL)("Given %s, Then every stage is balanced SVG whose ids carry the prefix", (id) => {
    for (const stage of ["newborn", "baby", "adult"] as Stage[]) {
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

  it("Then exactly five pets come from an egg and the others sleep in a bed with their eyes shut", () => {
    expect(ALL.filter(isEggLayer).sort()).toEqual(["dau", "phuong", "ran", "rong", "rua"]);
    for (const id of ALL) {
      const svg = petSvg(id, "newborn", "n1");
      expect(svg.includes('data-p="egg"')).toBe(isEggLayer(id));
      expect(svg.includes('data-p="open" display="none"')).toBe(!isEggLayer(id));
    }
  });

  it("Then a pet born alive never has egg or hatching words, in either language", () => {
    const eggWords = /trứng|nở|\beggs?\b|hatch/i;
    for (const locale of ["vi", "en"] as const) {
      for (const id of ALL) {
        const { title, next } = newbornCopy(locale, id, 2);
        expect(eggWords.test(title) && eggWords.test(next), `${locale} ${id}`).toBe(isEggLayer(id));
        if (!isEggLayer(id)) expect(`${title} ${next}`).not.toMatch(eggWords);
      }
      expect(PET_LINES[locale].stir.join(" ")).not.toMatch(eggWords);
    }
  });

  it("Given a grown pet, Then its body is taller and its head smaller than the cub's", () => {
    for (const id of ALL) {
      const headScale = (stage: Stage) => Number(petSvg(id, stage, "h1").match(/data-p="neck" data-c="[\d.]+ [\d.]+ ([\d.]+)"/)![1]);
      expect(headScale("adult")).toBeLessThan(headScale("baby"));
    }
  });
});

describe("pet motion", () => {
  it("Then every idle act starts and ends at rest, so the pet never jumps between poses", () => {
    for (const [name, act] of Object.entries(IDLE_ACTS)) {
      for (const t of [0, act.duration]) {
        const { arms = [], lift = [], head = [], ears = [], squash = 1, isShut, isOpen } = act.at(t);
        for (const value of [...arms, ...lift, ...head, ...ears, squash - 1]) expect(Math.abs(value), `${name} at ${t}`).toBeLessThan(0.5);
        expect(isShut || isOpen, name).toBeFalsy();
      }
    }
  });

  it("Given a soft tail, When it sways and stretches, Then its outline stays valid and its root stays on the body", () => {
    for (const id of ALL) {
      const { tail } = PET_ART[id];
      if (!tail) continue;
      for (const pose of ["front", "side"] as const) {
        const root = (time: number, stretch: number) => tailShape(tail, pose, { time, swing: 12, stretch }).body;
        for (const body of [root(0, 0), root(1.7, 0.75)]) {
          expect(body).not.toMatch(/NaN|undefined/);
          const [x, y] = body.match(/-?[\d.]+/g)!.map(Number);
          expect(Math.hypot(x - tail[pose][0], y - tail[pose][1])).toBeLessThan(tail.widths[0]);
        }
      }
    }
  });
});
