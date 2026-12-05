import { describe, expect, it, vi } from "vitest";
import { createPostReader, isDocumentRequest } from "@/features/access/server/post-read";
import { contentTarget, postTeaserTarget } from "@/features/content/server/preview-access";
import { normalizeGatePath } from "@/features/access/gate";
import { showsProBadge, upsellState } from "@/features/pro/upsell";
import { articleJsonLd } from "@/lib/structured-data";

describe("contentTarget: every URL variant of a post maps to the post", () => {
  it.each(["/posts/x/", "/posts/x.rsc", "/posts/x/index.rsc", "/posts/x/index.txt", "/en/posts/x/index.rsc", "/vi/posts/x/teaser/", "/posts/X/INDEX.TXT"])("%s", (path) => {
    expect(contentTarget(normalizeGatePath(path))).toEqual({ type: "post", slug: "x" });
  });
  it("does not treat other sub-paths as the post", () => {
    expect(contentTarget("/posts/x/other")).toBeNull();
    expect(postTeaserTarget("/posts/x/teaser")).toBe("x");
    expect(postTeaserTarget("/posts/x")).toBeNull();
  });
});

describe("Pro badge", () => {
  it("shows on pro and pro_only items for guests and members, never on free items or for Pro", () => {
    expect(showsProBadge("pro", null)).toBe(true);
    expect(showsProBadge("pro_only", { tier: "MEMBER" })).toBe(true);
    expect(showsProBadge("free", null)).toBe(false);
    expect(showsProBadge(undefined, null)).toBe(false);
    expect(showsProBadge("pro", { tier: "PRO" })).toBe(false);
    expect(showsProBadge("pro_only", { tier: "MEMBER", bypass: true })).toBe(false);
  });
});

describe("post trial upsell state", () => {
  const count = (remaining: number) => ({ used: 3 - remaining, limit: 3, remaining });
  const status = (posts?: ReturnType<typeof count>) => ({ tier: "MEMBER" as const, bypass: false, plans: [], paymentsEnabled: true, trial: { answers: count(3), code: count(3), mock: { used: 0, limit: 1, remaining: 1 }, posts } });
  it("guest → sign up for 3 posts a day; trial left → trial; used up or old API → exhausted", () => {
    expect(upsellState({ isSignedIn: false, status: null, kind: "posts" })).toEqual({ kind: "guest", perDay: 3 });
    expect(upsellState({ isSignedIn: true, status: status(count(2)), kind: "posts" })).toEqual({ kind: "trial", remaining: 2, limit: 3 });
    expect(upsellState({ isSignedIn: true, status: status(count(0)), kind: "posts" }).kind).toBe("exhausted");
    expect(upsellState({ isSignedIn: true, status: status(undefined), kind: "posts" })).toEqual({ kind: "exhausted", limit: 0 });
  });
});

describe("isDocumentRequest: only a real page open spends a trial read", () => {
  const h = (init: Record<string, string>) => new Headers(init);
  it.each([
    [{ "sec-fetch-dest": "document" }, "", true],
    [{}, "", true],
    [{ "sec-fetch-dest": "empty" }, "", false],
    [{ rsc: "1" }, "", false],
    [{ "sec-fetch-dest": "document" }, "_rsc=abc", false],
  ])("%j %s → %s", (headers, search, expected) => {
    expect(isDocumentRequest(h(headers), new URLSearchParams(search))).toBe(expected);
  });
});

describe("createPostReader", () => {
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  it("maps API answers and remembers an allowed read for a minute", async () => {
    const fetch = vi.fn().mockResolvedValueOnce(reply(200, { allowed: true, remaining: 2 })).mockResolvedValueOnce(reply(403, { error: "pro_required" }));
    let now = 0;
    const read = createPostReader({ origin: "http://api", token: "t", fetch, now: () => now });
    expect(await read("s", { post: "a", access: "pro" })).toEqual({ kind: "allowed", remaining: 2 });
    expect(await read("s", { post: "a", access: "pro", peek: true })).toEqual({ kind: "allowed" });
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(await read("s", { post: "b", access: "pro" })).toEqual({ kind: "pro_required" });
    now = 61_000;
    fetch.mockResolvedValueOnce(reply(401, {}));
    expect(await read("s", { post: "a", access: "pro" })).toEqual({ kind: "invalid" });
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ post: "a", access: "pro" });
  });
  it("fails closed when the API is down or no token is set", async () => {
    const read = createPostReader({ origin: "http://api", token: "t", fetch: vi.fn().mockRejectedValue(new Error("down")) });
    expect(await read("s", { post: "a", access: "pro" })).toEqual({ kind: "unavailable" });
    expect(await createPostReader({ origin: "http://api", token: "" })("s", { post: "a", access: "pro" })).toEqual({ kind: "unavailable" });
  });
});

describe("paywall JSON-LD", () => {
  const base = { locale: "vi" as const, slug: "x", title: "T", description: "D", date: "2026-01-01", tags: [], image: "/covers/x.png", author: "S", siteName: "S" };
  it("marks Pro posts as not free with the gated container selector; free posts unchanged", () => {
    expect(articleJsonLd({ ...base, paywalled: true })).toMatchObject({ isAccessibleForFree: false, hasPart: { "@type": "WebPageElement", isAccessibleForFree: false, cssSelector: ".pro-gated" } });
    expect(articleJsonLd(base)).not.toHaveProperty("isAccessibleForFree");
  });
});
