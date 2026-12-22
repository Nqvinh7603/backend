import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AI_ANSWERS_PER_DAY } from "./limits";
import { compareGroups, MAX_CONTENT } from "./plans-compare";

// Thẻ Pro Max ghi số bài thật: đếm lại thư mục nội dung API đang phục vụ và hạn mức AI mặc định của API.
const RESOURCES = path.resolve(__dirname, "../../../../api/src/main/resources");
const dirs = (name: string) =>
  fs
    .readdirSync(path.join(RESOURCES, name), { withFileTypes: true })
    .filter((entry) => entry.isDirectory()).length;

describe("Pro Max card counts", () => {
  it("matches the Review PR exercises the API ships", () => {
    expect(MAX_CONTENT.reviewPr).toBe(dirs("review-pr"));
  });

  it("matches the incident labs the API ships", () => {
    expect(MAX_CONTENT.incidentLabs).toBe(dirs("incident-labs"));
  });

  it("matches the API's default AI answers per day", () => {
    const yml = fs.readFileSync(path.join(RESOURCES, "application.yml"), "utf8");
    expect(yml).toContain(`free: \${AI_ANSWERS_FREE:${AI_ANSWERS_PER_DAY.free}}`);
    expect(yml).toContain(`pro: \${AI_ANSWERS_PRO:${AI_ANSWERS_PER_DAY.pro}}`);
    expect(yml).toContain(`max: \${AI_ANSWERS_MAX:${AI_ANSWERS_PER_DAY.max}}`);
  });
});

describe("compareGroups", () => {
  const groups = [{ title: "Interview", rows: [{ label: "Quiz", cells: ["Free", "All"] }, { label: "AI", cells: ["2", "10", "30"] }] }];
  const maxGroup = { title: "Hands-on", maxOnly: true, rows: [{ label: "Review PR", cells: ["1", "3", "30"] }] };

  it("without Max: two columns and no Max-only group", () => {
    const result = compareGroups(groups, maxGroup, false);
    expect(result.map((group) => group.title)).toEqual(["Interview"]);
    expect(result[0].rows.map((row) => row.cells)).toEqual([["Free", "All"], ["2", "10"]]);
  });

  it("with Max: Max copies Pro unless the row names it, and the Max-only group stays flagged", () => {
    const result = compareGroups(groups, maxGroup, true);
    expect(result[0].rows.map((row) => row.cells)).toEqual([["Free", "All", "All"], ["2", "10", "30"]]);
    expect(result.find((group) => group.title === "Hands-on")?.maxOnly).toBe(true);
  });
});
