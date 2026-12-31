import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COURSE_PLANS, includesCourse } from "./course-offer";

const V104 = fs.readFileSync(path.resolve(process.cwd(), "../api/src/main/resources/db/migration/V104__courses_in_every_max.sql"), "utf8");

describe("Plans that include the paid courses", () => {
  it("are the ones the API opens them for", () => {
    const listed = /'\{(MAX_[A-Z0-9_,]+)\}'/.exec(V104)?.[1].split(",");
    expect([...COURSE_PLANS].sort()).toEqual(listed?.sort());
  });

  it("are every Max plan and no Pro plan", () => {
    expect(["MAX_1M", "MAX_3M", "MAX_12M", "PRO_12M", "PRO_LIFE"].filter((code) => includesCourse({ code }))).toEqual(["MAX_1M", "MAX_3M", "MAX_12M"]);
  });
});
