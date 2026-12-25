import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { describe, expect, it } from "vitest";

// Hai tầng câu hỏi (25/12/2026): bộ ghi `tier: extended` trong _index.md, câu ghi `tier: extended | core` để đi ngược bộ.
// vi và en phải xếp tầng giống nhau, và phần hay hỏi phải gọn (chủ dự án: "tinh gọn, những cái cốt lõi").
const ROOT = path.join(process.cwd(), "../../src/content/interview");

function tiers(locale: string) {
  const core: string[] = [];
  const all = new Map<string, boolean>();
  for (const topic of fs.readdirSync(path.join(ROOT, locale), { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
    const dir = path.join(ROOT, locale, topic.name);
    const sets: { id: string; tier?: string }[] = matter(fs.readFileSync(path.join(dir, "_index.md"), "utf8")).data.subtopics ?? [];
    for (const set of sets) expect([undefined, "extended"], `${locale}/${topic.name} set ${set.id}`).toContain(set.tier);
    const extendedSets = new Set(sets.filter((set) => set.tier === "extended").map((set) => set.id));
    for (const file of fs.readdirSync(dir).filter((name) => /^[^_].*\.md$/.test(name))) {
      const { tier, subtopic } = matter(fs.readFileSync(path.join(dir, file), "utf8")).data;
      expect([undefined, "core", "extended"], `${locale}/${topic.name}/${file}`).toContain(tier);
      const isExtended = tier === "extended" || (tier !== "core" && extendedSets.has(subtopic));
      all.set(file, isExtended);
      if (!isExtended) core.push(file);
    }
  }
  return { core, all };
}

describe("interview tiers", () => {
  const vi = tiers("vi");
  const en = tiers("en");

  it("vi and en put every question in the same tier", () => {
    expect([...en.all].sort()).toEqual([...vi.all].sort());
  });

  it("keeps the common tier lean", () => {
    expect(vi.core.length).toBeGreaterThanOrEqual(250);
    expect(vi.core.length).toBeLessThanOrEqual(360);
  });
});
