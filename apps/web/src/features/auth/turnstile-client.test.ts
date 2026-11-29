import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetTurnstileSiteKey, turnstileProblem, turnstileSiteKey } from "./turnstile-client";

const reply = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("turnstileSiteKey", () => {
  beforeEach(() => forgetTurnstileSiteKey());

  it("Given the API serves a site key, When asked twice, Then returns it and asks the API once", async () => {
    const fetcher = vi.fn(() => reply(200, { siteKey: "1x00000000000000000000AA" }));
    expect(await turnstileSiteKey(fetcher as typeof fetch)).toBe("1x00000000000000000000AA");
    expect(await turnstileSiteKey(fetcher as typeof fetch)).toBe("1x00000000000000000000AA");
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith("/api/auth/turnstile", expect.anything());
  });

  it("Given Turnstile is off (siteKey null or empty), Then null so no widget renders", async () => {
    expect(await turnstileSiteKey((() => reply(200, { siteKey: null })) as typeof fetch)).toBeNull();
    forgetTurnstileSiteKey();
    expect(await turnstileSiteKey((() => reply(200, { siteKey: "" })) as typeof fetch)).toBeNull();
  });

  it("Given the API is unreachable, Then null now and the next form asks again", async () => {
    expect(await turnstileSiteKey((() => Promise.reject(new TypeError("network"))) as typeof fetch)).toBeNull();
    expect(await turnstileSiteKey((() => reply(503, {})) as typeof fetch)).toBeNull();
    expect(await turnstileSiteKey((() => reply(200, { siteKey: "k" })) as typeof fetch)).toBe("k");
  });
});

describe("turnstileProblem", () => {
  it("maps the API's Turnstile problem codes and ignores the rest", () => {
    expect(turnstileProblem("turnstile_required")).toBe("failed");
    expect(turnstileProblem("turnstile_failed")).toBe("failed");
    expect(turnstileProblem("turnstile_unavailable")).toBe("unavailable");
    expect(turnstileProblem("invalid_credentials")).toBeNull();
    expect(turnstileProblem(undefined)).toBeNull();
  });
});
