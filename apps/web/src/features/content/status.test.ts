import { describe, expect, it } from "vitest";
import { duePublishCount, EMPTY_STATUS_MAP, featuredFirst, frontmatterStatus, isListed, isPublic, resolveStatus, toStatusMap } from "./status";

const NOW = Date.parse("2026-11-26T00:00:00Z");
const map = toStatusMap({
  version: "3.0",
  items: [
    { type: "post", slug: "a", lang: "*", status: "hidden", featured: true },
    { type: "post", slug: "a", lang: "en", status: "published" },
    { type: "post", slug: "b", lang: "*", status: "members" },
    { type: "post", slug: "c", lang: "*", publishAt: "2026-12-01T00:00:00Z" },
    { type: "question", slug: "q", lang: "*", status: "hidden" },
  ],
});

describe("resolveStatus", () => {
  it("given no override or frontmatter, when resolving, then published and not featured", () => {
    expect(resolveStatus(EMPTY_STATUS_MAP, "post", "x", "vi", {}, NOW)).toEqual({ status: "published", featured: false, publishAt: undefined, scheduled: false, access: "free" });
  });

  it("given a shared hidden row and an English override, when resolving each language, then the language row wins field by field", () => {
    expect(resolveStatus(map, "post", "a", "vi", {}, NOW).status).toBe("hidden");
    const en = resolveStatus(map, "post", "a", "en", {}, NOW);
    expect(en.status).toBe("published");
    expect(en.featured).toBe(true);
  });

  it("given a database override, when the frontmatter says otherwise, then the override wins; without one the frontmatter applies", () => {
    expect(resolveStatus(map, "post", "b", "vi", { status: "hidden" }, NOW).status).toBe("members");
    expect(resolveStatus(EMPTY_STATUS_MAP, "post", "b", "vi", { status: "hidden" }, NOW).status).toBe("hidden");
  });

  it("given a future publish time, when resolving before and after it, then hidden until then", () => {
    expect(resolveStatus(map, "post", "c", "vi", {}, NOW)).toMatchObject({ status: "hidden", scheduled: true });
    expect(resolveStatus(map, "post", "c", "vi", {}, Date.parse("2026-12-02T00:00:00Z"))).toMatchObject({ status: "published", scheduled: false });
    expect(resolveStatus(EMPTY_STATUS_MAP, "post", "d", "vi", { status: "members", publishAt: "2026-12-01T00:00:00Z" }, NOW).status).toBe("hidden");
  });

  it("given a featured question, when resolving, then questions are never featured", () => {
    expect(resolveStatus(EMPTY_STATUS_MAP, "question", "q", "vi", { featured: true }, NOW).featured).toBe(false);
  });

  it("lists members-only items but not hidden ones; only published items are public", () => {
    const members = resolveStatus(map, "post", "b", "vi", {}, NOW);
    expect([isListed(members), isPublic(members)]).toEqual([true, false]);
    const hidden = resolveStatus(map, "question", "q", "vi", {}, NOW);
    expect([isListed(hidden), isPublic(hidden)]).toEqual([false, false]);
  });
});

describe("frontmatterStatus", () => {
  it("given valid and invalid fields, when parsing, then keeps only the valid ones", () => {
    expect(frontmatterStatus({ status: "members", featured: true, publishAt: new Date("2026-12-01T01:00:00Z") })).toEqual({ status: "members", featured: true, publishAt: "2026-12-01T01:00:00.000Z" });
    expect(frontmatterStatus({ status: "draft", featured: "yes", publishAt: "soon" })).toEqual({});
  });
});

it("duePublishCount grows as schedules fall due", () => {
  expect(duePublishCount(map, [{ publishAt: "2026-11-01T00:00:00Z" }], NOW)).toBe(1);
  expect(duePublishCount(map, [{ publishAt: "2026-11-01T00:00:00Z" }], Date.parse("2026-12-05T00:00:00Z"))).toBe(2);
});

it("featuredFirst keeps the order of the rest", () => {
  expect(featuredFirst([{ id: 1 }, { id: 2, featured: true }, { id: 3 }]).map((item) => item.id)).toEqual([2, 1, 3]);
});

describe("question access", () => {
  const NOW_ = Date.parse("2026-11-26T00:00:00Z");
  it("given no frontmatter access and no override, then pro (fail closed)", () => {
    expect(resolveStatus(EMPTY_STATUS_MAP, "question", "q", "vi", {}, NOW_).access).toBe("pro");
  });

  it("given frontmatter access free, then free; a shared override wins; a language row wins over shared", () => {
    expect(resolveStatus(EMPTY_STATUS_MAP, "question", "q", "vi", frontmatterStatus({ access: "free" }), NOW_).access).toBe("free");
    const map = toStatusMap({ version: "1", items: [{ type: "question", slug: "q", lang: "*", access: "pro" }, { type: "question", slug: "q", lang: "en", access: "free" }] });
    expect(resolveStatus(map, "question", "q", "vi", { access: "free" }, NOW_).access).toBe("pro");
    expect(resolveStatus(map, "question", "q", "en", { access: "pro" }, NOW_).access).toBe("free");
  });

  it("given a typo in frontmatter or a bad override value, then ignored", () => {
    expect(frontmatterStatus({ access: "FREE" }).access).toBeUndefined();
    const map = toStatusMap({ version: "1", items: [{ type: "question", slug: "q", lang: "*", access: "open" as never }] });
    expect(resolveStatus(map, "question", "q", "vi", { access: "free" }, NOW_).access).toBe("free");
  });

  it("posts default to free, and take pro / pro_only from frontmatter or an override", () => {
    expect(resolveStatus(EMPTY_STATUS_MAP, "post", "p", "vi", {}, NOW_).access).toBe("free");
    expect(resolveStatus(EMPTY_STATUS_MAP, "post", "p", "vi", { access: "pro" }, NOW_).access).toBe("pro");
    const map = toStatusMap({ version: "v", items: [{ type: "post", slug: "p", lang: "*", access: "pro_only" }] });
    expect(resolveStatus(map, "post", "p", "vi", { access: "pro" }, NOW_).access).toBe("pro_only");
  });

  it("accepts pro_only in frontmatter and keeps questions pro by default", () => {
    expect(frontmatterStatus({ access: "pro_only" }).access).toBe("pro_only");
    expect(frontmatterStatus({ access: "gold" }).access).toBeUndefined();
    expect(resolveStatus(EMPTY_STATUS_MAP, "question", "q", "vi", {}, NOW_).access).toBe("pro");
  });
});
