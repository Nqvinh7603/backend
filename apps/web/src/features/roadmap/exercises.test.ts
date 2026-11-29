import { describe, expect, it } from "vitest";
import { projectPhases } from "@shared/data/project";
import { exercisesByStage } from "./exercises";
import { stages } from "./stages";

const labs = projectPhases.flatMap((phase) => phase.labs).map((slug, index) => ({ slug, number: index + 1, title: slug }));

describe("roadmap stage exercises", () => {
  const byStage = exercisesByStage(labs);

  it("Given an exercise inside a Java Core post, Then it shows under the Java Core stage", () => {
    expect(byStage.get("java-basics")?.map((lab) => lab.slug)).toEqual(["bat-bien-equals-hashcode-va-final", "ke-thua-dong-goi-va-da-hinh", "exception-trong-java", "wrapper-bigdecimal-va-string"]);
  });

  it("Given a post listed in two stages, Then its exercise shows only under the first one", () => {
    const where = [...byStage].filter(([, list]) => list.some((lab) => lab.slug === "orm-va-jpa-phan-2")).map(([id]) => id);
    expect(where).toEqual(["database"]);
  });

  it("Given a stage whose posts hold no exercise, Then it has no exercise row", () => {
    expect(byStage.has("production")).toBe(false);
  });

  it("Given every exercise whose post is on the roadmap, Then it is mapped exactly once, in exercise order", () => {
    const mapped = [...byStage.values()].flat();
    expect(new Set(mapped.map((lab) => lab.slug)).size).toBe(mapped.length);
    for (const list of byStage.values()) expect(list.map((lab) => lab.number)).toEqual([...list.map((lab) => lab.number)].sort((a, b) => a - b));
    const stageIds = new Set(stages.map((stage) => stage.id));
    for (const id of byStage.keys()) expect(stageIds.has(id)).toBe(true);
  });

  it("Given a post that is not on the roadmap, Then its exercise is not attached to any stage", () => {
    expect(exercisesByStage([{ slug: "not-on-the-roadmap", number: 1, title: "x" }]).size).toBe(0);
  });
});
