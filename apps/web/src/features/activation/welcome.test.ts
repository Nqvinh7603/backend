import { describe, expect, it } from "vitest";
import { STARTERS } from "./onboarding";
import { learnLessons } from "@shared/data/learn";
import { CHOICES, isGoal, isLevel, LEVELS, NEW_LEARNER, starterPath, startersFor, welcomeExit } from "./welcome";
import { welcomeStrings } from "./welcome-strings";

describe("welcome: level → three starters", () => {
  it("Given each level, Then one free question, one easy exercise and one simulation, in checklist order", () => {
    for (const level of LEVELS) {
      const starters = startersFor(level);
      expect(starters.map((s) => s.key)).toEqual(["answer", "code", "simulation"]);
      expect(starters[0].path).toMatch(/^\/interview\/[a-z-]+\/[a-z0-9-]+\/$/);
      expect(starters[1].path).toMatch(/^\/practice\/[a-z0-9-]+\/$/);
      expect(starters[2].path).toMatch(/^\/architecture\/[a-z0-9-]+\/$/);
      for (const starter of starters) expect(starter.title.vi && starter.title.en).toBeTruthy();
    }
  });

  it("Given the levels, Then concrete deep links per level", () => {
    expect(startersFor("junior").map((s) => s.path)).toEqual(["/interview/caching-redis/cache-aside-pattern/", "/practice/sua-ai-hashmap-key-thieu-hashcode/", "/architecture/cache-aside/"]);
    expect(startersFor("middle")[2].path).toBe("/architecture/kafka-consumer-group/");
    expect(startersFor("senior")[2].path).toBe("/architecture/outbox/");
  });

  it("Given a level (or none), Then the checklist step links follow it, falling back to the default starters", () => {
    expect(starterPath("simulation", "middle", STARTERS)).toBe("/architecture/kafka-consumer-group/");
    expect(starterPath("answer", null, STARTERS)).toBe(STARTERS.answer);
    expect(starterPath("code", "guru", STARTERS)).toBe(STARTERS.code);
    expect(isLevel("senior")).toBe(true);
    expect(isLevel("Senior")).toBe(false);
  });
});

describe("welcome: somebody who cannot code yet", () => {
  it("Given the choices, Then \"new\" comes first and every choice has a name and a description in both languages", () => {
    expect(CHOICES).toEqual(["new", ...LEVELS]);
    for (const locale of ["vi", "en"] as const) {
      for (const choice of CHOICES) {
        const copy = welcomeStrings(locale).levels[choice];
        expect(copy.name && copy.body, `${locale}/${choice}`).toBeTruthy();
      }
    }
  });

  it("Given a new learner, Then what is saved is a level and a goal the API knows", () => {
    expect(isLevel("new")).toBe(false);
    expect(isLevel(NEW_LEARNER.level)).toBe(true);
    expect(isGoal(NEW_LEARNER.goal)).toBe(true);
  });

  it("Given a new learner who finishes, Then the next page is the first lesson of the path; skipping leads home", () => {
    expect(welcomeExit(true, false)).toBe(`/learn/${learnLessons[0].slug}/`);
    expect(welcomeExit(true, true)).toBe("/");
    expect(welcomeExit(false, false)).toBe("/");
  });
});
