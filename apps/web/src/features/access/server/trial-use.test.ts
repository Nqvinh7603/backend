import { describe, expect, it, vi } from "vitest";
import { createTrialRecorder } from "./trial-use";

const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("trial recorder (proxy → POST /api/internal/pro/trials)", () => {
  it("Given the API allows, When the same session opens the same item again within a minute, Then the API is asked once", async () => {
    const fetch = vi.fn(async () => reply(200, { allowed: true }));
    const use = createTrialRecorder({ origin: "http://api", token: "t", fetch });
    expect(await use("s1", { item: "lab/orm-va-jpa-phan-2", access: "pro" })).toEqual({ kind: "allowed" });
    expect(await use("s1", { item: "lab/orm-va-jpa-phan-2", access: "pro" })).toEqual({ kind: "allowed" });
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("http://api/api/internal/pro/trials");
    expect((init.headers as Record<string, string>)["X-Content-Token"]).toBe("t");
    expect(JSON.parse(String(init.body))).toEqual({ item: "lab/orm-va-jpa-phan-2", access: "pro" });
  });

  it("Given the trial is used up, Then pro_required and the next request asks again", async () => {
    const fetch = vi.fn(async () => reply(403, { error: "pro_required" }));
    const use = createTrialRecorder({ origin: "http://api", token: "t", fetch });
    expect(await use("s1", { item: "sql/duplicate-emails", access: "pro" })).toEqual({ kind: "pro_required" });
    await use("s1", { item: "sql/duplicate-emails", access: "pro" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("Given an older API (404), an error or no token, Then it fails closed", async () => {
    expect(await createTrialRecorder({ origin: "http://api", token: "t", fetch: vi.fn(async () => reply(404)) })("s", { item: "sql/x", access: "pro" })).toEqual({ kind: "unavailable" });
    expect(await createTrialRecorder({ origin: "http://api", token: "t", fetch: vi.fn(async () => Promise.reject(new Error("down"))) })("s", { item: "sql/x", access: "pro" })).toEqual({ kind: "unavailable" });
    expect(await createTrialRecorder({ origin: "http://api", token: "", fetch: vi.fn() })("s", { item: "sql/x", access: "pro" })).toEqual({ kind: "unavailable" });
    expect(await createTrialRecorder({ origin: "http://api", token: "t", fetch: vi.fn(async () => reply(401)) })("s", { item: "sql/x", access: "pro" })).toEqual({ kind: "invalid" });
  });
});
