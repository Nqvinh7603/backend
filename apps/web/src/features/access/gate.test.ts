import { describe, expect, it } from "vitest";
import { classifyGuestPreview, gatedNext, guestPreviewPath, hasFileSuffix, isDecodablePath, isGatedRequest, isIndexable, normalizeGatePath, previewRouteTarget, ROBOTS_GATED_PREFIXES, safeNext } from "./gate";

describe("members-only gate: URL variants", () => {
  it.each([
    "/book/",
    "/book",
    "/en/book/",
    "/vi/book/",
    "/BOOK/",
    "/Book",
    "/%62ook/",
    "/%2562ook/",
    "//book/",
    "/posts/../book/",
    "/book.rsc",
    "/vi/book.html",
    "/vi/book.segments/_tree.segment.rsc",
    "/practice/sql/data/top-users/",
    "/en/practice/sql/solution/top-users/",
    "/practice/sample/order-list-endpoint/",
    "/practice/sample/review-pr/solution/",
    "/vi/book/database.prefetch.rsc",
    "/book/index.rsc",
    "/en/review/answers/some-post/",
    "/me/saved/",
    "/admin",
  ])("given %s, when checked, then it is members-only", (path) => {
    expect(isGatedRequest(path)).toBe(true);
  });

  it.each(["/", "/en/", "/posts/", "/posts/redis-cache/", "/en/posts/kafka/", "/about/", "/login/", "/signup/", "/reset-password/", "/invite/abc/", "/roadmap/", "/en/roadmap/", "/roadmapping/", "/bookmarks/", "/vi/posts/x.rsc"])(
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

  it.each(["/interview/skim/", "/en/interview/skim/", "/interview/review/", "/interview/mock/", "/en/interview/mock/locked/", "/interview/answers/jvm/", "/interview/answers/jvm/gc-tuning/", "/interview/jvm/gc-tuning/locked/", "/interview/jvm/gc-tuning/preview/", "/INTERVIEW/Review/"])(
    "given %s, when a guest opens it, then it still needs a session",
    (path) => {
      expect(isGatedRequest(path)).toBe(true);
    },
  );

  it("given question pages, when robots and sitemap check them, then they are indexable and only member parts are blocked", () => {
    expect(isIndexable("/interview/collections-dsa/hashmap-internals/")).toBe(true);
    expect(isIndexable("/interview/review/")).toBe(false);
    expect(ROBOTS_GATED_PREFIXES).not.toContain("/interview");
    expect(ROBOTS_GATED_PREFIXES).toEqual(expect.arrayContaining(["/interview/review", "/interview/mock", "/interview/answers", "/book", "/review", "/me", "/admin", "/practice/sql/data", "/practice/sql/solution", "/preview"]));
  });
});

// Mô phỏng và Bài tập mở bản xem trước cho khách (05/12/2026): mục lục và trang một mục không cần đăng nhập (proxy chọn
// bản theo phiên), lập chỉ mục được; dữ liệu chấm / lời giải SQL và route nội bộ /preview/ thì không.
describe("guest previews of simulations and exercises", () => {
  it.each([
    ["/architecture", { kind: "list" }],
    ["/project", { kind: "list" }],
    ["/practice", { kind: "list" }],
    ["/practice/sample/review-pr", { kind: "list" }],
    ["/practice/sample/incident-labs", { kind: "list" }],
    ["/practice/sample/aws-labs", { kind: "list" }],
    ["/practice/sql", { kind: "list" }],
    ["/practice/trace", { kind: "list" }],
    ["/architecture/kafka-consumer-group", { kind: "architecture", slug: "kafka-consumer-group" }],
    ["/project/exception-trong-java", { kind: "project", slug: "exception-trong-java" }],
    ["/practice/sua-ai-bigdecimal-equals", { kind: "practice", slug: "sua-ai-bigdecimal-equals" }],
    ["/practice/sql/top-users", { kind: "sql", slug: "top-users" }],
  ])("Given %s, When classified, Then it is a guest preview %o", (path, expected) => {
    expect(classifyGuestPreview(path)).toEqual(expected);
    expect(isGatedRequest(`${path}/`)).toBe(false);
    expect(isGatedRequest(`/en${path}/`)).toBe(false);
    expect(isIndexable(`${path}/`)).toBe(true);
  });

  it.each(["/practice/sample/other", "/practice/sample/review-pr/solution", "/practice/sql/data/top-users", "/practice/sql/solution/top-users", "/practice/sql/data", "/architecture/a/b", "/project/x/y", "/practice/Bad_Slug", "/book/database"])(
    "Given %s, When a guest opens it, Then it still needs a session and is not indexable",
    (path) => {
      expect(classifyGuestPreview(path)).toBeNull();
      expect(isGatedRequest(`${path}/`)).toBe(true);
      expect(isIndexable(`${path}/`)).toBe(false);
    },
  );

  it("Given the internal preview route, When typed directly, Then it maps back to the canonical URL and is never indexable", () => {
    expect(previewRouteTarget("/preview/architecture/cache-aside")).toEqual({ kind: "architecture", slug: "cache-aside" });
    expect(previewRouteTarget("/preview/sql/top-users")).toEqual({ kind: "sql", slug: "top-users" });
    expect(previewRouteTarget("/preview/admin/x")).toBeNull();
    expect(previewRouteTarget("/preview/architecture/x/y")).toBeNull();
    expect(guestPreviewPath({ kind: "sql", slug: "top-users" })).toBe("/practice/sql/top-users/");
    expect(guestPreviewPath({ kind: "practice", slug: "a" })).toBe("/practice/a/");
    expect(isIndexable("/preview/architecture/cache-aside/")).toBe(false);
  });
});

describe("isDecodablePath (proxy answers 404 instead of Next's 500)", () => {
  it.each(["/posts/%ff/", "/%ff/", "/posts/%e0%a4/", "/en/posts/%c3/"])("Given %s, Then not decodable", (path) => {
    expect(isDecodablePath(path)).toBe(false);
  });

  it.each(["/posts/kafka/", "/posts/%C4%91%E1%BB%93ng/", "/en/", "/tags/c%23/"])("Given %s, Then decodable", (path) => {
    expect(isDecodablePath(path)).toBe(true);
  });
});

describe("safeNext", () => {
  it.each([["/roadmap/", "/roadmap/"], ["//evil.com", null], ["/\\evil.com", null], ["https://evil.com", null], [undefined, null]])("given %s, then %s", (value, expected) => {
    expect(safeNext(value)).toBe(expected);
  });

  // Given a next value a browser would normalise to another origin, when it is checked, then it is rejected.
  it.each([
    "/\t/evil.com",
    "/\n/evil.com",
    "/\r/evil.com",
    "/%09/evil.com",
    "/%0a/evil.com",
    "/%0D/evil.com",
    "/%5cevil.com",
    "/%2f/evil.com",
    "\\\\evil.com",
    "/\\/evil.com",
    "//evil.com",
    "https://evil.com",
    "javascript:alert(1)",
    "/%ff",
    "",
  ])("rejects %j", (value) => {
    expect(safeNext(value)).toBeNull();
  });

  // Given a normal internal path, when it is checked, then path, query and hash are kept.
  it.each([
    ["/practice/sql/", "/practice/sql/"],
    ["/en/interview/?tab=pro&x=1", "/en/interview/?tab=pro&x=1"],
    ["/posts/kafka/#phan-2", "/posts/kafka/#phan-2"],
    ["/a/../b/", "/b/"],
  ])("keeps %s", (value, expected) => {
    expect(safeNext(value)).toBe(expected);
  });
});

describe("gatedNext (guest sent to sign-up keeps the query)", () => {
  it("keeps ?gift= so the code survives sign-up", () => {
    expect(gatedNext("/me/pro/", "?gift=THREADS20")).toBe("/me/pro/?gift=THREADS20");
    expect(safeNext(gatedNext("/me/pro/", "?gift=THREADS20"))).toBe("/me/pro/?gift=THREADS20");
  });
  it("adds the trailing slash and works without a query", () => {
    expect(gatedNext("/en/me/pro", "")).toBe("/en/me/pro/");
  });
});
