import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COURSE_PLANS, includesCourse } from "./course-offer";

const V90 = fs.readFileSync(path.resolve(process.cwd(), "../api/src/main/resources/db/migration/V90__course.sql"), "utf8");

describe("Plans that include the e-wallet course", () => {
  it("are the ones the API opens it for", () => {
    const listed = /'\{(MAX_[A-Z0-9_,]+)\}'/.exec(V90)?.[1].split(",");
    expect([...COURSE_PLANS].sort()).toEqual(listed?.sort());
  });

  it("are Max for 3 and 12 months, not 1 month and not Pro", () => {
    expect(["MAX_1M", "MAX_3M", "MAX_12M", "PRO_12M"].filter((code) => includesCourse({ code }))).toEqual(["MAX_3M", "MAX_12M"]);
  });
});
