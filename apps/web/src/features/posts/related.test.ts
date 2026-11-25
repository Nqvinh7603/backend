import { describe, expect, it } from "vitest";
import { relatedPosts } from "./related";

const post = (slug: string, tags: string[], area?: string, date = "2026-01-01") => ({ slug, tags, area, date });
const stages: Record<string, string> = { a: "db", b: "db", c: "spring", d: "db", e: "spring" };
const stageOf = (slug: string) => stages[slug];

describe("relatedPosts", () => {
  it("given shared tags and stage, when ranking, then tag overlap outweighs stage", () => {
    const current = post("a", ["index", "sql"], "database");
    const result = relatedPosts(current, [current, post("b", [], "database"), post("c", ["index", "sql"]), post("d", ["sql"])], stageOf);
    expect(result.map((item) => item.slug)).toEqual(["c", "d", "b"]);
  });

  it("given equal scores, when ranking, then newer posts come first", () => {
    const current = post("a", ["x"]);
    const result = relatedPosts(current, [post("b", [], undefined, "2026-01-01"), post("d", [], undefined, "2026-03-01")], stageOf);
    expect(result.map((item) => item.slug)).toEqual(["d", "b"]);
  });

  it("given unrelated posts, when ranking, then they are left out and the limit holds", () => {
    const current = post("c", ["jpa"]);
    const many = Array.from({ length: 8 }, (_, index) => post(`p${index}`, ["jpa"]));
    expect(relatedPosts(current, [post("a", ["redis"]), ...many], stageOf, 4)).toHaveLength(4);
    expect(relatedPosts(current, [post("a", ["redis"])], stageOf)).toEqual([]);
  });
});
