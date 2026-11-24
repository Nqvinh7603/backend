import { describe, expect, it } from "vitest";
import { hasFileSuffix, isGatedRequest, normalizeGatePath, safeNext } from "./gate";

describe("members-only gate: URL variants", () => {
  it.each([
    "/roadmap/",
    "/roadmap",
    "/en/roadmap/",
    "/vi/roadmap/",
    "/ROADMAP/",
    "/Roadmap",
    "/%72oadmap/",
    "/%2572oadmap/",
    "//roadmap/",
    "/posts/../roadmap/",
    "/roadmap.rsc",
    "/vi/roadmap.html",
    "/vi/roadmap.segments/_tree.segment.rsc",
    "/vi/book/database.prefetch.rsc",
    "/book/index.rsc",
    "/en/review/answers/some-post/",
    "/me/saved/",
    "/admin",
  ])("given %s, when checked, then it is members-only", (path) => {
    expect(isGatedRequest(path)).toBe(true);
  });

  it.each(["/", "/en/", "/posts/", "/posts/redis-cache/", "/en/posts/kafka/", "/about/", "/login/", "/signup/", "/reset-password/", "/invite/abc/", "/roadmapping/", "/bookmarks/", "/vi/posts/x.rsc"])(
    "given public page %s, when checked, then guests may open it",
    (path) => {
      expect(isGatedRequest(path)).toBe(false);
    },
  );

  it("given an undecodable escape, when normalized, then it does not throw", () => {
    expect(normalizeGatePath("/%E0%A4%A/roadmap/")).toBe("/%e0%a4%a/roadmap");
  });

  it("given Next file suffixes, when checked, then they are recognized as non-page URLs", () => {
    expect(hasFileSuffix("/roadmap.rsc")).toBe(true);
    expect(hasFileSuffix("/vi/roadmap.segments/_tree.segment.rsc")).toBe(true);
    expect(hasFileSuffix("/roadmap/")).toBe(false);
  });
});

describe("safeNext", () => {
  it.each([["/roadmap/", "/roadmap/"], ["//evil.com", null], ["/\\evil.com", null], ["https://evil.com", null], [undefined, null]])("given %s, then %s", (value, expected) => {
    expect(safeNext(value)).toBe(expected);
  });
});
