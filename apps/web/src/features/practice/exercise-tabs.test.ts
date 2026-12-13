import { describe, expect, it } from "vitest";
import { EXERCISE_TABS, exerciseTabHref, readExerciseTab, visibleExerciseTabs } from "./exercise-tabs";

const NONE = { reviewPr: false, incidentLabs: false };
const BOTH = { reviewPr: true, incidentLabs: true };
const ALL = { reviewPr: true, incidentLabs: true, awsLabs: true };

describe("Exercises tabs (Write code · Review PR · Incident labs · Project)", () => {
  it("given someone neither gated tab opens for, when any ?tab= is in the URL, then there are no tabs (today's page)", () => {
    expect(visibleExerciseTabs(NONE)).toBeNull();
    for (const value of [null, "", "code", "review-pr", "incident-labs", "project", "junk"]) {
      expect(readExerciseTab(value, NONE), String(value)).toBeNull();
    }
  });

  it("given the owner, when the URL has no or an unknown tab, then Write code is selected", () => {
    expect(readExerciseTab(null, BOTH)).toBe("code");
    expect(readExerciseTab("", BOTH)).toBe("code");
    expect(readExerciseTab("REVIEW-PR", BOTH)).toBe("code");
    expect(readExerciseTab("write", BOTH)).toBe("code");
  });

  it("given the owner, when ?tab=review-pr, ?tab=incident-labs or ?tab=project, then that tab is selected", () => {
    expect(readExerciseTab("review-pr", BOTH)).toBe("review-pr");
    expect(readExerciseTab("incident-labs", BOTH)).toBe("incident-labs");
    expect(readExerciseTab("project", BOTH)).toBe("project");
  });

  it("orders the tabs Write code, Review PR, Incident labs, AWS lab, Project", () => {
    expect(EXERCISE_TABS).toEqual(["code", "review-pr", "incident-labs", "aws-labs", "project"]);
    expect(visibleExerciseTabs(BOTH)).toEqual(["code", "review-pr", "incident-labs", "project"]);
  });

  it("given only the incident labs gate opens, then there is no Review PR tab and ?tab=review-pr falls back to Write code", () => {
    const access = { reviewPr: false, incidentLabs: true };
    expect(visibleExerciseTabs(access)).toEqual(["code", "incident-labs", "project"]);
    expect(readExerciseTab("review-pr", access)).toBe("code");
    expect(readExerciseTab("incident-labs", access)).toBe("incident-labs");
  });

  it("given only the Review PR gate opens, then there is no Incident labs tab", () => {
    const access = { reviewPr: true, incidentLabs: false };
    expect(visibleExerciseTabs(access)).toEqual(["code", "review-pr", "project"]);
    expect(readExerciseTab("incident-labs", access)).toBe("code");
  });

  it("given only the AWS lab gate opens, then the tabs are Write code, AWS lab, Project", () => {
    const access = { reviewPr: false, incidentLabs: false, awsLabs: true };
    expect(visibleExerciseTabs(access)).toEqual(["code", "aws-labs", "project"]);
    expect(readExerciseTab("aws-labs", access)).toBe("aws-labs");
    expect(readExerciseTab("aws-labs", BOTH)).toBe("code");
    expect(exerciseTabHref("vi", "aws-labs")).toBe("/project/?tab=aws-labs");
  });

  it("links each tab to its own URL; Write code is the bare page so old links keep working", () => {
    expect(exerciseTabHref("vi", "code")).toBe("/project/");
    expect(exerciseTabHref("vi", "review-pr")).toBe("/project/?tab=review-pr");
    expect(exerciseTabHref("vi", "incident-labs")).toBe("/project/?tab=incident-labs");
    expect(exerciseTabHref("en", "project")).toBe("/en/project/?tab=project");
    for (const tab of EXERCISE_TABS) expect(readExerciseTab(new URL(exerciseTabHref("en", tab), "https://x").searchParams.get("tab"), ALL)).toBe(tab);
  });
});
