import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { AI_ANSWERS_PER_DAY } from "./limits";
import { withDeals } from "./auto-deal";
import { compareGroups, MAX_CONTENT, maxPlanToOpen } from "./plans-compare";
import type { ProPlan } from "./types";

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

  it("with Max: Max copies Pro unless the row names it, and the Max-only group comes first", () => {
    const result = compareGroups(groups, maxGroup, true);
    expect(result.map((group) => group.title)).toEqual(["Hands-on", "Interview"]);
    expect(result[0].maxOnly).toBe(true);
    expect(result[1].rows.map((row) => row.cells)).toEqual([["Free", "All", "All"], ["2", "10", "30"]]);
  });
});

describe("The Max column button", () => {
  const plan = (code: string, months: number, priceVnd: number): ProPlan => ({ code, name: code, months, priceVnd, tier: "MAX" });
  const plans = [plan("MAX_1M", 1, 99_000), plan("MAX_3M", 3, 249_000), plan("MAX_12M", 12, 699_000)];

  // 24/12/2026: only deals that carry a code counted, so the button opened Max 3 months at 249.000đ during the 49.000đ deal.
  it("Given a deal the server applies by itself, Then it opens the plan on sale", () => {
    expect(maxPlanToOpen(withDeals(plans, [{ planCode: "MAX_1M", priceVnd: 49_000, endsAt: null }]))?.code).toBe("MAX_1M");
  });

  it("Given no deal, Then Max 3 months, else the first Max plan, else nothing", () => {
    expect(maxPlanToOpen(plans)?.code).toBe("MAX_3M");
    expect(maxPlanToOpen([plans[0]])?.code).toBe("MAX_1M");
    expect(maxPlanToOpen([])).toBeUndefined();
  });
});
