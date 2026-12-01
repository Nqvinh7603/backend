import { describe, expect, it } from "vitest";
import { hasFileSuffix, isGatedRequest, isIndexable, normalizeGatePath, ROBOTS_GATED_PREFIXES, safeNext } from "./gate";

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

describe("interview: guest preview", () => {
  it.each(["/interview/", "/en/interview/", "/interview/java/", "/interview/collections-dsa/hashmap-internals/", "/en/interview/security/oauth2-vs-oidc-authorization-code-pkce/", "/interview/jvm/gc.rsc"])(
    "given %s, when a guest opens it, then it is not behind the login gate",
    (path) => {
      expect(isGatedRequest(path)).toBe(false);
    },
  );

  it.each(["/interview/skim/", "/en/interview/skim/", "/interview/quiz/", "/en/interview/quiz/", "/interview/review/", "/interview/mock/", "/en/interview/mock/locked/", "/interview/answers/jvm/", "/interview/answers/jvm/gc-tuning/", "/interview/jvm/gc-tuning/locked/", "/interview/jvm/gc-tuning/preview/", "/INTERVIEW/Review/"])(
    "given %s, when a guest opens it, then it still needs a session",
    (path) => {
      expect(isGatedRequest(path)).toBe(true);
    },
  );

  it("given question pages, when robots and sitemap check them, then they are indexable and only member parts are blocked", () => {
    expect(isIndexable("/interview/collections-dsa/hashmap-internals/")).toBe(true);
    expect(isIndexable("/interview/review/")).toBe(false);
    expect(ROBOTS_GATED_PREFIXES).not.toContain("/interview");
    expect(ROBOTS_GATED_PREFIXES).toEqual(expect.arrayContaining(["/interview/review", "/interview/mock", "/interview/answers", "/roadmap"]));
  });
});

describe("safeNext", () => {
  it.each([["/roadmap/", "/roadmap/"], ["//evil.com", null], ["/\\evil.com", null], ["https://evil.com", null], [undefined, null]])("given %s, then %s", (value, expected) => {
    expect(safeNext(value)).toBe(expected);
  });
});
