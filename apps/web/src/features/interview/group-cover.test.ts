import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { coverOfGroup } from "./group-cover";
import { INTERVIEW_GROUPS } from "./groups";

const css = readFileSync(join(process.cwd(), "src/features/notebook/book-colors.css"), "utf8");

describe("coverOfGroup", () => {
  it("gives every topic group its own notebook colour, never shared", () => {
    const covers = INTERVIEW_GROUPS.map((group) => coverOfGroup(group.id));
    expect(new Set(covers).size).toBe(INTERVIEW_GROUPS.length);
    for (const cover of covers) expect(css).toContain(`[data-nb-book="${cover}"]`);
  });
});
