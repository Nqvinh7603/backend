import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { isGated } from "@/features/access/gate";
import { labAccess } from "@/features/labs/access";
import { getSqlExercises } from "@/features/sql-practice/server/catalog";
import { orderedFlows } from "@/features/simulations/layout";
import { API_COUNTS, HUB_GROUPS, HUB_ROWS } from "./practice-hub-model";
import { parseProperties } from "./properties";

vi.mock("server-only", () => ({}));

const RESOURCES = path.join(process.cwd(), "../api/src/main/resources");
const sample = (key: string) => HUB_ROWS.find((row) => row.key === key)!.samplePath;
const slugOf = (key: string) => sample(key).split("/").filter(Boolean).pop()!;

describe("practice hub", () => {
  it("Given a guest, When opening any sample or open list from the hub, Then no login wall", () => {
    for (const row of HUB_ROWS) {
      expect(isGated(row.samplePath.replace(/\/$/, "")), row.samplePath).toBe(false);
      if (row.isListOpen) expect(isGated(row.listPath.replace(/[?#].*$/, "").replace(/\/$/, "")), row.listPath).toBe(false);
    }
  });

  it("Given the samples of real exercises, Then each one is a free exercise", () => {
    expect(orderedFlows.map((flow) => flow.id)).toContain(slugOf("simulations"));
    expect(getSqlExercises("vi").find((item) => item.slug === slugOf("sql"))?.access).toBe("free");
    expect(labAccess(slugOf("miniwallet"))).toBe("free");
    const java = parseProperties(fs.readFileSync(path.join(RESOURCES, "exercises", slugOf("java"), "exercise.properties"), "utf8"));
    expect(java.access).toBe("free");
  });

  it("Given the four groups, Then every kind appears once and beginners meet Java first", () => {
    expect(HUB_GROUPS.map((group) => group.rows.map((row) => row.key))).toEqual([["java", "sql", "trace"], ["review", "incident"], ["miniwallet", "aws"], ["simulations"]]);
  });

  it("Given the exercises the API ships, Then the counts on the hub match", () => {
    const labs = fs.readdirSync(path.join(RESOURCES, "aws-labs")).map((slug) => JSON.parse(fs.readFileSync(path.join(RESOURCES, "aws-labs", slug, "lab.json"), "utf8")));
    expect(API_COUNTS.aws).toEqual({ total: labs.length, free: labs.filter((lab) => lab.access === "FREE").length });
    expect(API_COUNTS.review.total).toBe(fs.readdirSync(path.join(RESOURCES, "review-pr")).length);
    expect(API_COUNTS.incident.total).toBe(fs.readdirSync(path.join(RESOURCES, "incident-labs")).length);
  });
});
