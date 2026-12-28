import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STAGE_THEMES } from "@/features/posts/covers";
import { INTERVIEW_GROUPS } from "./groups";
import { TECH_LOGOS } from "./tech-logo";
import { GROUP_LOGOS, groupBackdropSrc, groupLogoSrc, groupVisual, levelSplit, wideCards } from "./group-visual";

describe("groupVisual", () => {
  it("gives every interview group a roadmap stage colour", () => {
    for (const group of INTERVIEW_GROUPS) {
      const visual = groupVisual(group.id);
      expect(STAGE_THEMES[visual.stage], group.id).toBeDefined();
      expect(visual.color).toBe(STAGE_THEMES[visual.stage].bg);
    }
  });

  it("falls back to the default colour and no logos for an unknown group", () => {
    expect(groupVisual("nope")).toEqual({ stage: "", color: "#334155", logos: [] });
  });

  it("has a pre-rendered SVG for every logo (node scripts/build-group-logos.mjs)", () => {
    for (const logo of [...GROUP_LOGOS, ...Object.values(TECH_LOGOS)]) expect(existsSync(join(process.cwd(), "public", groupLogoSrc(logo))), logo).toBe(true);
  });
});

describe("groupBackdropSrc", () => {
  it("points every group at a pre-rendered stage backdrop (node scripts/build-post-covers.mjs)", () => {
    for (const group of INTERVIEW_GROUPS) {
      expect(groupBackdropSrc(group.id)).toBe(`/covers/backdrops/${groupVisual(group.id).stage}.svg`);
      expect(existsSync(join(process.cwd(), "public", groupBackdropSrc(group.id))), group.id).toBe(true);
    }
  });

  it("falls back to the default backdrop for an unknown group", () => {
    expect(groupBackdropSrc("nope")).toBe("/covers/backdrops/default.svg");
    expect(existsSync(join(process.cwd(), "public/covers/backdrops/default.svg"))).toBe(true);
  });
});

// Ô chiếm bởi n thẻ khi các thẻ rộng tính 2 ô: phải chia hết cho số cột (không hàng nào thiếu).
const cells = (count: number, columns: 2 | 3) => count + wideCards(count, columns).length;

describe("wideCards", () => {
  it("fills every row for the seven groups: 2+1/3/1+2 on three columns, 2/2+2+2 on two", () => {
    expect(wideCards(7, 3)).toEqual([0, 6]);
    expect(wideCards(7, 2)).toEqual([0]);
  });

  it("leaves full grids alone", () => {
    expect(wideCards(6, 3)).toEqual([]);
    expect(wideCards(4, 2)).toEqual([]);
  });

  it("widens only the last card when three columns leave two over", () => {
    expect(wideCards(5, 3)).toEqual([4]);
  });

  it("leaves filtered grids with fewer cards than columns alone", () => {
    expect(wideCards(1, 3)).toEqual([]);
    expect(wideCards(2, 3)).toEqual([]);
    expect(wideCards(1, 2)).toEqual([]);
    expect(wideCards(0, 3)).toEqual([]);
  });

  it("never leaves a half-empty row from 2 to 12 cards", () => {
    for (let count = 2; count <= 12; count++) {
      expect(cells(count, 2) % 2, `${count} on 2`).toBe(0);
      if (count >= 3) expect(cells(count, 3) % 3, `${count} on 3`).toBe(0);
    }
  });
});

describe("levelSplit", () => {
  it("splits counts into percentages in Junior, Mid, Senior order", () => {
    expect(levelSplit({ junior: 1, mid: 2, senior: 1 })).toEqual([
      { level: "junior", count: 1, percent: 25 },
      { level: "mid", count: 2, percent: 50 },
      { level: "senior", count: 1, percent: 25 },
    ]);
  });

  it("keeps all three levels at 0% when a group has no questions", () => {
    expect(levelSplit({ junior: 0, mid: 0, senior: 0 }).map((item) => item.percent)).toEqual([0, 0, 0]);
  });
});
