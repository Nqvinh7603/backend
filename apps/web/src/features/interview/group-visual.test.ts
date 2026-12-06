import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { STAGE_THEMES } from "@/features/posts/covers";
import { INTERVIEW_GROUPS } from "./groups";
import { GROUP_LOGOS, groupLogoSrc, groupVisual, levelSplit } from "./group-visual";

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
    for (const logo of GROUP_LOGOS) expect(existsSync(join(process.cwd(), "public", groupLogoSrc(logo))), logo).toBe(true);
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
