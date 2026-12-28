import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { groupOfTopic } from "@/features/interview/groups";
import { stages as interviewStages } from "@/features/roadmap/stages";
import { learnStages } from "@shared/data/learn";
import { nextStages } from "@shared/data/roadmap-next";

const root = path.resolve(process.cwd(), "../..");
const steps = nextStages.flatMap((stage) => stage.steps);

describe("roadmap stages 7 to 12", () => {
  it("Given a step, Then its article (vi and en) or exercise really exists, and no step comes twice", () => {
    for (const step of steps) {
      const files = "post" in step ? ["vi", "en"].map((locale) => `src/content/posts/${locale}/${step.post}.md`) : [`apps/api/src/main/resources/exercises/${step.exercise}`];
      for (const file of files) expect(existsSync(path.join(root, file)), file).toBe(true);
    }
    const slugs = steps.map((step) => ("post" in step ? step.post : step.exercise));
    expect(new Set(slugs).size).toBe(slugs.length);
  });

  it("Given a stage, Then its #id is not taken by another stage and its questions page exists", () => {
    const taken = [...learnStages, ...interviewStages].map((stage) => stage.id);
    for (const stage of nextStages) {
      expect(taken).not.toContain(stage.id);
      expect(groupOfTopic(stage.topic), stage.topic).toBeDefined();
    }
  });

  it("Given the last lesson of stage 6, Then it sends people to stage 7", () => {
    for (const locale of ["vi", "en"]) expect(readFileSync(path.join(root, `src/content/learn/${locale}/hoc-tiep-gi.md`), "utf8")).toContain(`/roadmap/#${nextStages[0].id})`);
  });
});
