import { describe, expect, it } from "vitest";
import { DATA_CACHE_CONTROL, EDGE_CACHE_EXPRESSION, isEdgeCacheEligible, isSharedDataPath, withPrivateCookies, type EdgeRequest } from "./edge-cache";

const guest: EdgeRequest = { method: "GET", path: "/posts/", query: "", cookie: "sr_src=threads; sr_mc=1", rscHeader: null };

describe("isEdgeCacheEligible", () => {
  it("given a returning guest opening a public page, when checked, then the edge may serve it", () => {
    expect(isEdgeCacheEligible(guest)).toBe(true);
  });

  it("given a client navigation (rsc header with matching _rsc param), then the edge may serve it", () => {
    expect(isEdgeCacheEligible({ ...guest, query: "_rsc=abc12", rscHeader: "1" })).toBe(true);
  });

  it.each([
    ["session cookie", { cookie: "sr_src=direct; SESSION=abc" }],
    ["view-as cookie", { cookie: "sr_src=direct; sr_view_as=FREE" }],
    ["impersonation cookie", { cookie: "sr_imp=1; sr_src=direct" }],
    ["first visit (no sr_src: proxy must record the source)", { cookie: "" }],
    ["invite / campaign link", { query: "ref=r-abcd2345" }],
    ["email link", { query: "x=1&ref=email-reengage" }],
    ["API call", { path: "/api/health" }],
    ["internal route", { path: "/internal/content-status/" }],
    ["POST", { method: "POST" }],
    ["rsc header without _rsc (poisoning attempt)", { rscHeader: "1" }],
    ["_rsc param without rsc header (poisoning attempt)", { query: "_rsc=abc12" }],
  ])("given %s, then the request always goes to the origin", (_name, override) => {
    expect(isEdgeCacheEligible({ ...guest, ...override })).toBe(false);
  });
});

describe("EDGE_CACHE_EXPRESSION", () => {
  it("names every bypass cookie and the source cookie", () => {
    for (const part of ['not http.cookie contains "SESSION="', 'not http.cookie contains "sr_view_as="', 'not http.cookie contains "sr_imp="', 'http.cookie contains "sr_src="', 'not http.request.uri.query contains "ref="']) {
      expect(EDGE_CACHE_EXPRESSION).toContain(part);
    }
  });
});

describe("isSharedDataPath", () => {
  it("given the static JSON for search / library / resume, then it gets the short shared TTL instead of Next's 30 days", () => {
    for (const path of ["/search/pages/", "/search/questions/", "/search/library/"]) expect(isSharedDataPath(path)).toBe(true);
    expect(DATA_CACHE_CONTROL).toContain("s-maxage=300");
  });

  it("given a normal page, then the origin's own header is kept", () => {
    for (const path of ["/posts/", "/search", "/interview/java/"]) expect(isSharedDataPath(path)).toBe(false);
  });
});

describe("withPrivateCookies", () => {
  it("given a response that sets a cookie, then it becomes private even if the page was static", () => {
    const headers = new Headers({ "Cache-Control": "s-maxage=300, stale-while-revalidate=3300" });
    headers.append("Set-Cookie", "sr_src=threads; Path=/");
    withPrivateCookies(headers);
    expect(headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("given a response without cookies, then the origin Cache-Control is kept", () => {
    const headers = new Headers({ "Cache-Control": "s-maxage=300, stale-while-revalidate=3300" });
    withPrivateCookies(headers);
    expect(headers.get("Cache-Control")).toBe("s-maxage=300, stale-while-revalidate=3300");
  });
});
