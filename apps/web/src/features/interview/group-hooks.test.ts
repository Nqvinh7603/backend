import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GROUP_HOOKS } from "./group-hooks";
import { INTERVIEW_GROUPS } from "./groups";

const ROOT = path.join(process.cwd(), "../../src/content/interview");

describe("sample questions of the interview index", () => {
  it("Given every group, Then it shows two questions that exist in both languages inside that group", () => {
    expect(Object.keys(GROUP_HOOKS).sort()).toEqual(INTERVIEW_GROUPS.map((group) => group.id).sort());
    for (const group of INTERVIEW_GROUPS) {
      const hooks = GROUP_HOOKS[group.id];
      expect(hooks, group.id).toHaveLength(2);
      for (const slug of hooks)
        for (const locale of ["vi", "en"]) expect(group.topics.some((topic) => fs.existsSync(path.join(ROOT, locale, topic, `${slug}.md`))), `${locale} ${slug}`).toBe(true);
    }
  });
});
