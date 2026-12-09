import { describe, expect, it } from "vitest";
import { EXERCISE_TABS, exerciseTabHref, readExerciseTab } from "./exercise-tabs";

describe("Exercises tabs (Write code · Review PR · Project)", () => {
  it("given someone the Review PR gate does not open for, when any ?tab= is in the URL, then there are no tabs (today's page)", () => {
    for (const value of [null, "", "code", "review-pr", "project", "junk"]) {
      expect(readExerciseTab(value, false), String(value)).toBeNull();
    }
  });

  it("given the owner, when the URL has no or an unknown tab, then Write code is selected", () => {
    expect(readExerciseTab(null, true)).toBe("code");
    expect(readExerciseTab("", true)).toBe("code");
    expect(readExerciseTab("REVIEW-PR", true)).toBe("code");
    expect(readExerciseTab("write", true)).toBe("code");
  });

  it("given the owner, when ?tab=review-pr or ?tab=project, then that tab is selected", () => {
    expect(readExerciseTab("review-pr", true)).toBe("review-pr");
    expect(readExerciseTab("project", true)).toBe("project");
  });

  it("orders the tabs Write code, Review PR, Project", () => {
    expect(EXERCISE_TABS).toEqual(["code", "review-pr", "project"]);
  });

  it("links each tab to its own URL; Write code is the bare page so old links keep working", () => {
    expect(exerciseTabHref("vi", "code")).toBe("/project/");
    expect(exerciseTabHref("vi", "review-pr")).toBe("/project/?tab=review-pr");
    expect(exerciseTabHref("en", "project")).toBe("/en/project/?tab=project");
    for (const tab of EXERCISE_TABS) expect(readExerciseTab(new URL(exerciseTabHref("en", tab), "https://x").searchParams.get("tab"), true)).toBe(tab);
  });
});
