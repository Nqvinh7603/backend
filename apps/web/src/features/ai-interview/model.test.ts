import { describe, expect, it } from "vitest";
import { weakestTopics, type Item } from "./model";

const item = (topic: string, score?: number): Item => ({ position: 0, slug: `${topic}-q`, topic, title: "Q", grade: score === undefined ? null : { score, passed: score >= 7, covered: [], missing: [], mistakes: [], betterAnswer: "" } });

describe("weakestTopics", () => {
  it("Given graded answers, When summarised, Then topics under 7 come lowest first and unanswered ones are ignored", () => {
    expect(weakestTopics([item("jpa", 3), item("jpa", 5), item("sql", 8), item("tx", 2), item("cache")])).toEqual(["tx", "jpa"]);
  });

  it("Given every topic passed, Then nothing to review", () => {
    expect(weakestTopics([item("sql", 9), item("tx", 7)])).toEqual([]);
  });
});
