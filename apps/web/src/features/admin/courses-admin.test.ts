import { describe, expect, it } from "vitest";
import { donePercent, hasLearnerFilters, learnersPath, readLearnersView } from "./courses-admin";

const view = (search: string) => readLearnersView(new URLSearchParams(search));

describe("admin courses: filters in the URL", () => {
  it("Given no filter, Then every learner of every course", () => {
    expect(learnersPath(view(""))).toBe("/admin/courses/learners?page=0&size=50");
    expect(hasLearnerFilters(view(""))).toBe(false);
  });

  it("Given a course, a way in and a name, Then all three reach the API", () => {
    expect(learnersPath(view("course=git&via=FREE&q=%20Lan%20"))).toBe("/admin/courses/learners?page=0&size=50&course=git&via=FREE&q=Lan");
    expect(hasLearnerFilters(view("via=TRIAL"))).toBe(true);
  });

  it("Given a value typed by hand that does not exist, Then it is ignored", () => {
    expect(learnersPath(view("course=../x&via=NOPE"))).toBe("/admin/courses/learners?page=0&size=50");
  });

  it("Given page 3 of 25 rows, Then the API gets a page counted from 0", () => {
    expect(learnersPath(view("page=3&size=25"))).toBe("/admin/courses/learners?page=2&size=25");
  });

  it("Progress never passes 100, and a course without chapters is 0", () => {
    expect(donePercent({ done: 3, chapters: 14 })).toBe(21);
    expect(donePercent({ done: 12, chapters: 10 })).toBe(100);
    expect(donePercent({ done: 0, chapters: 0 })).toBe(0);
  });
});
