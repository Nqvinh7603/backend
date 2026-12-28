import { describe, expect, it } from "vitest";
import { learnStages } from "@shared/data/learn";
import { ENTRIES, neighbors, pathProgress } from "./path";
import { FIRST_LESSON_PATH, lessonPath, type StageInfo } from "./types";

const stage = (id: string, slugs: string[]): StageInfo => ({ id, number: 1, title: id, outcome: "", why: "", hours: 1, lessons: slugs.map((slug) => ({ slug, title: slug, goal: "", minutes: 5, kind: "lesson" })) });
const stages = [stage("a", ["a1", "a2"]), stage("b", ["b1", "b2"])];

describe("learning path", () => {
  it("Given the last lesson of a stage, Then the next one opens the following stage", () => {
    expect(neighbors(stages, "a2")).toMatchObject({ prev: { slug: "a1" }, next: { slug: "b1" }, nextStage: { id: "b" } });
    expect(neighbors(stages, "a1")?.nextStage).toBeUndefined();
    expect(neighbors(stages, "b2")?.next).toBeUndefined();
    expect(neighbors(stages, "nope")).toBeNull();
  });

  it("Given a new visitor, Then the first lesson is next", () => {
    expect(pathProgress(stages, undefined)).toMatchObject({ done: 0, total: 4, next: { lesson: { slug: "a1" } } });
  });

  it("Given someone who started at a later stage, Then they go on from there, and come back to what they skipped at the end", () => {
    expect(pathProgress(stages, { b1: 1 }).next?.lesson.slug).toBe("b2");
    expect(pathProgress(stages, { b1: 1, b2: 2 }).next?.lesson.slug).toBe("a1");
    expect(pathProgress(stages, { a1: 1, a2: 1, b1: 1, b2: 2 })).toMatchObject({ done: 4, next: undefined, byStage: { a: { done: 2, total: 2 } } });
  });

  it("Given someone new at sign-up, Then the lesson opened for them is the first of the path", () => {
    expect(FIRST_LESSON_PATH).toBe(lessonPath(learnStages[0].lessons[0].slug));
  });

  it("Given the two shortcuts, Then each one opens a real stage", () => {
    for (const entry of ENTRIES) expect(learnStages.map((item) => item.id)).toContain(entry.stage);
  });
});
