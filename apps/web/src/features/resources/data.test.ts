import { describe, expect, it } from "vitest";
import { isIndexable } from "@/features/access/gate";
import { logoByKey } from "@/features/posts/tech-logos";
import { filterItems, GUEST_LIMIT, isInternal, RESOURCE_TAGS, resourceSteps, resourceTitle, totalResources } from "./data";
import { resourceStrings } from "./strings";

const items = resourceSteps.flatMap((step) => step.items);
const words = (value: string) => value.trim().split(/\s+/).length;

describe("resource data integrity", () => {
  it("Four steps, each with vi + en title and intro, and more items than guests see", () => {
    expect(resourceSteps.map((step) => step.id)).toEqual(["foundations", "ai", "tools", "interview"]);
    for (const step of resourceSteps) {
      expect(step.title.vi && step.title.en && step.intro.vi && step.intro.en).toBeTruthy();
      expect(step.items.length).toBeGreaterThan(GUEST_LIMIT);
    }
  });

  it("Ids are unique and the total matches the sum of steps", () => {
    expect(new Set(items.map((item) => item.id)).size).toBe(items.length);
    expect(new Set(items.map((item) => item.href)).size).toBe(items.length);
    expect(totalResources).toBe(items.length);
  });

  it("Every item has a vi + en title and a vi + en why of at most 25 words", () => {
    for (const item of items) {
      expect(resourceTitle(item, "vi"), item.id).toBeTruthy();
      expect(resourceTitle(item, "en"), item.id).toBeTruthy();
      for (const locale of ["vi", "en"] as const) {
        expect(item.why[locale].trim(), `${item.id} ${locale}`).not.toBe("");
        expect(words(item.why[locale]), `${item.id} ${locale}`).toBeLessThanOrEqual(25);
      }
    }
  });

  it("External links are valid https URLs; internal links are /…/ paths", () => {
    for (const item of items) {
      if (isInternal(item.href)) {
        expect(item.href, item.id).toMatch(/^\/[a-z0-9/-]+\/$/);
      } else {
        const url = new URL(item.href);
        expect(url.protocol, item.id).toBe("https:");
      }
    }
  });

  it("Tags and logos are known and every tag has a label in both languages", () => {
    for (const item of items) {
      expect(RESOURCE_TAGS).toContain(item.tag);
      if (item.logo) expect(logoByKey(item.logo), item.id).toBeDefined();
    }
    for (const tag of RESOURCE_TAGS) {
      expect(resourceStrings("vi").tags[tag]).toBeTruthy();
      expect(resourceStrings("en").tags[tag]).toBeTruthy();
    }
  });

  it("The AI step carries the safety note in both languages", () => {
    const ai = resourceSteps.find((step) => step.id === "ai")!;
    expect(ai.note?.vi).toBe("Đọc SKILL.md trước khi cài; chỉ cài từ nguồn tin cậy.");
    expect(ai.note?.en).toBeTruthy();
  });

  it("The page itself is public and indexable", () => {
    expect(isIndexable("/resources/")).toBe(true);
  });
});

describe("filterItems", () => {
  const all = resourceSteps[0].items;

  it("Given no tag and no query, Then every item", () => {
    expect(filterItems(all, "vi", null, "")).toHaveLength(all.length);
  });

  it("Given a tag, Then only items with that tag", () => {
    const result = filterItems(all, "vi", "spring", "");
    expect(result.length).toBeGreaterThan(0);
    expect(result.every((item) => item.tag === "spring")).toBe(true);
  });

  it("Given a query without accents, Then it matches accented Vietnamese text", () => {
    expect(filterItems(all, "vi", null, "lo trinh").map((item) => item.id)).toContain("steelreed-roadmap");
    expect(filterItems(all, "en", null, "KAFKA").map((item) => item.id)).toEqual(["kafka-docs"]);
  });

  it("Given a query that matches nothing, Then empty", () => {
    expect(filterItems(all, "en", null, "zzz-nothing")).toEqual([]);
  });
});
