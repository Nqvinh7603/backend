import { describe, expect, it, vi } from "vitest";
import { createViewRecorder } from "./view-record";

const input = { question: "jvm/gc-tuning", ip: "203.0.113.9", country: "VN", userAgent: "test" };
const reply = (status: number, body?: unknown) => vi.fn(async () => new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));

describe("view recorder", () => {
  it("given the API allows, then allowed and the session + token are forwarded with the view", async () => {
    const fetch = reply(200, { allowed: true, count: 1, limit: 60 });
    const record = createViewRecorder({ origin: "http://api", token: "t", fetch });
    expect(await record("abc", input)).toEqual({ kind: "allowed" });
    expect(fetch).toHaveBeenCalledWith("http://api/api/internal/pro/views", expect.objectContaining({ method: "POST", body: JSON.stringify(input), headers: expect.objectContaining({ Cookie: "SESSION=abc", "X-Content-Token": "t" }) }));
  });

  it("given the daily limit, then limit with the reset time", async () => {
    const record = createViewRecorder({ origin: "http://api", token: "t", fetch: reply(429, { error: "daily_limit", resetAt: "2026-11-26T17:00:00Z" }) });
    expect(await record("abc", input)).toEqual({ kind: "limit", resetAt: "2026-11-26T17:00:00Z" });
  });

  it("given Pro ended, then pro_required", async () => {
    const record = createViewRecorder({ origin: "http://api", token: "t", fetch: reply(403, { error: "pro_required" }) });
    expect(await record("abc", input)).toEqual({ kind: "pro_required" });
  });

  it("given a Max-only question for a Pro member without it, when the API says max_required, then locked like pro_required", async () => {
    const record = createViewRecorder({ origin: "http://api", token: "t", fetch: reply(403, { error: "max_required" }) });
    expect(await record("abc", { ...input, access: "max" })).toEqual({ kind: "pro_required" });
  });

  it.each([[500], [403], [429], [404]])("given an unexpected %s, then unavailable (fail closed)", async (status) => {
    const record = createViewRecorder({ origin: "http://api", token: "t", fetch: reply(status, { error: "other" }) });
    expect(await record("abc", input)).toEqual({ kind: "unavailable" });
  });

  it("given the API is down or no token is configured, then unavailable", async () => {
    const down = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    expect(await createViewRecorder({ origin: "http://api", token: "t", fetch: down })("abc", input)).toEqual({ kind: "unavailable" });
    const fetch = reply(200);
    expect(await createViewRecorder({ origin: "http://api", token: "", fetch })("abc", input)).toEqual({ kind: "unavailable" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("given an allowed view, when the same session opens it again within a minute, then the API is not asked again", async () => {
    let t = 0;
    const fetch = reply(200);
    const record = createViewRecorder({ origin: "http://api", token: "t", fetch, now: () => t });
    await record("abc", input);
    t = 59_000;
    await record("abc", input);
    expect(fetch).toHaveBeenCalledTimes(1);
    t = 61_000;
    await record("abc", input);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("given a refusal, then it is not remembered", async () => {
    const fetch = reply(429, { error: "daily_limit" });
    const record = createViewRecorder({ origin: "http://api", token: "t", fetch });
    await record("abc", input);
    await record("abc", input);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});
