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
