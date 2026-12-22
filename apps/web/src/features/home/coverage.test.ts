import { describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { countLearned, packSlugs, slugCode } from "./coverage";

vi.mock("server-only", () => ({}));

describe("coverage", () => {
  it("counts only the learned questions of the group", () => {
    const packed = packSlugs(["cache-aside-pattern", "redis-data-types", "cache-stampede"]);
    expect(countLearned(packed, new Set([slugCode("cache-stampede"), slugCode("gc-basics")]))).toBe(1);
    expect(countLearned(packed, new Set())).toBe(0);
  });

  it("gives every real question its own code", () => {
    const root = path.join(process.cwd(), "../../src/content/interview/vi");
    const slugs = fs.readdirSync(root).flatMap((topic) => (fs.statSync(path.join(root, topic)).isDirectory() ? fs.readdirSync(path.join(root, topic)) : [])).filter((file) => /^[^_].*\.md$/.test(file)).map((file) => file.slice(0, -3));
    expect(new Set(slugs.map(slugCode)).size).toBe(new Set(slugs).size);
  });
});
