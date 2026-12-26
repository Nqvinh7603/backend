import { describe, expect, it, vi } from "vitest";
import { createSessionChecker } from "./session-check";

function api(status: number | "throw") {
  return vi.fn(async () => {
    if (status === "throw") throw new Error("ECONNREFUSED");
    return new Response(null, { status });
  });
}

describe("session check against the API", () => {
  it("given no cookie, when checked, then invalid without calling the API", async () => {
    const fetch = api(204);
    expect(await createSessionChecker({ origin: "http://api", fetch })(undefined)).toBe("invalid");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("given a real session, when the API answers 204, then valid and the cookie is forwarded", async () => {
    const fetch = api(204);
    expect(await createSessionChecker({ origin: "http://api", fetch })("abc")).toBe("valid");
    expect(fetch).toHaveBeenCalledWith("http://api/api/auth/session", expect.objectContaining({ headers: expect.objectContaining({ Cookie: "SESSION=abc" }) }));
  });

  it("given a fake cookie, when the API answers 401, then invalid", async () => {
    expect(await createSessionChecker({ origin: "http://api", fetch: api(401) })("x")).toBe("invalid");
  });

  it.each([500, 502, 503, "throw" as const])("given the API fails (%s), when checked, then unavailable (fail closed)", async (status) => {
    expect(await createSessionChecker({ origin: "http://api", fetch: api(status) })("x")).toBe("unavailable");
  });

  it("given a cached answer, when checked again within the TTL, then the API is not called again", async () => {
    let t = 0;
    const fetch = api(204);
    const check = createSessionChecker({ origin: "http://api", fetch, now: () => t, ttlMs: 5_000 });
    await check("abc");
    t = 4_999;
    await check("abc");
    expect(fetch).toHaveBeenCalledTimes(1);
    t = 5_001;
    await check("abc");
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("given concurrent checks of one session, then a single API call is made", async () => {
    const fetch = api(204);
    const check = createSessionChecker({ origin: "http://api", fetch });
    await Promise.all([check("abc"), check("abc"), check("abc")]);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("given the API was down, when it recovers, then the next check asks again (failures are not cached)", async () => {
    let status: number | "throw" = "throw";
    const fetch = vi.fn(async () => {
      if (status === "throw") throw new Error("down");
      return new Response(null, { status });
    });
    const check = createSessionChecker({ origin: "http://api", fetch });
    expect(await check("abc")).toBe("unavailable");
    status = 204;
    expect(await check("abc")).toBe("valid");
  });

  it("given more sessions than maxEntries, then the oldest are evicted", async () => {
    const fetch = api(204);
    const check = createSessionChecker({ origin: "http://api", fetch, maxEntries: 2 });
    await check("a");
    await check("b");
    await check("c");
    await check("a");
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

describe("session tier", () => {
  const json = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } }));

  it("given the API answers 200 with tier PRO, when asked for info, then PRO", async () => {
    const check = createSessionChecker({ origin: "http://api", fetch: json({ tier: "PRO", bypass: false }) });
    expect(await check.info("abc")).toEqual({ state: "valid", tier: "PRO", bypass: false });
  });

  it("given an admin, when asked, then bypass is carried", async () => {
    const check = createSessionChecker({ origin: "http://api", fetch: json({ tier: "PRO", bypass: true }) });
    expect((await check.info("abc")).bypass).toBe(true);
  });

  it("given the owner with unreleased features, then only flags that are exactly true are carried", async () => {
    const owner = createSessionChecker({ origin: "http://api", fetch: json({ tier: "PRO", bypass: true, reviewPr: true, incidentLabs: true, petGarden: true }) });
    expect(await owner.info("abc")).toEqual({ state: "valid", tier: "PRO", bypass: true, reviewPr: true, incidentLabs: true, petGarden: true });
    const member = createSessionChecker({ origin: "http://api", fetch: json({ tier: "MEMBER", bypass: false, reviewPr: false, incidentLabs: "true", petGarden: false }) });
    expect(await member.info("abc")).toEqual({ state: "valid", tier: "MEMBER", bypass: false });
  });

  it.each([{ tier: "pro" }, { tier: "GOD" }, {}, "nonsense"])("given an unexpected body %j, then MEMBER (never upgraded by guess)", async (body) => {
    const check = createSessionChecker({ origin: "http://api", fetch: json(body) });
    expect(await check.info("abc")).toMatchObject({ state: "valid", tier: "MEMBER" });
  });

  it("given an old API answering 204, then MEMBER", async () => {
    const check = createSessionChecker({ origin: "http://api", fetch: api(204) });
    expect(await check.info("abc")).toEqual({ state: "valid", tier: "MEMBER", bypass: false });
  });

  it("given state and info for one session, then one API call serves both", async () => {
    const fetch = json({ tier: "PRO" });
    const check = createSessionChecker({ origin: "http://api", fetch });
    expect(await check("abc")).toBe("valid");
    expect((await check.info("abc")).tier).toBe("PRO");
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("given a new account that has not done the onboarding flow, when the API says so, then onboarding is carried (only when true)", async () => {
    const answer = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
    expect(await createSessionChecker({ origin: "http://api", fetch: answer({ tier: "MEMBER", bypass: false, onboarding: true }) }).info("a")).toEqual({ state: "valid", tier: "MEMBER", bypass: false, onboarding: true });
    expect(await createSessionChecker({ origin: "http://api", fetch: answer({ tier: "MEMBER", bypass: false, onboarding: false }) }).info("a")).toEqual({ state: "valid", tier: "MEMBER", bypass: false });
    expect(await createSessionChecker({ origin: "http://api", fetch: answer({ tier: "MEMBER", onboarding: "yes" }) }).info("a")).toEqual({ state: "valid", tier: "MEMBER", bypass: false });
  });

  it("given a session that reads Max-only questions, when the API says so, then maxQuestions is carried (only when exactly true)", async () => {
    const answer = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));
    expect(await createSessionChecker({ origin: "http://api", fetch: answer({ tier: "PRO", bypass: false, maxQuestions: true }) }).info("a")).toEqual({ state: "valid", tier: "PRO", bypass: false, maxQuestions: true });
    expect(await createSessionChecker({ origin: "http://api", fetch: answer({ tier: "PRO", bypass: false, maxQuestions: false }) }).info("a")).toEqual({ state: "valid", tier: "PRO", bypass: false });
    expect(await createSessionChecker({ origin: "http://api", fetch: answer({ tier: "PRO", maxQuestions: "true" }) }).info("a")).toEqual({ state: "valid", tier: "PRO", bypass: false });
  });
});
