import { describe, expect, it, vi } from "vitest";
import { needsLaunch } from "@/features/access/feature-gate";
import { applyViewAs } from "@/features/access/view-as";
import { createLaunchedFeatures, launchOf } from "./launched-features";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("Launched features (guest view of the feature flags)", () => {
  it("Given the API lists notebook for everyone and reviewPr for members, When asked per feature, Then everyone / members / closed", async () => {
    const fetch = vi.fn(async () => json({ everyone: ["notebook"], members: ["notebook", "reviewPr"] }));
    const launched = await createLaunchedFeatures({ origin: "http://api", fetch })();
    expect(launchOf(launched, "notebook")).toBe("everyone");
    expect(launchOf(launched, "reviewPr")).toBe("members");
    expect(launchOf(launched, "incidentLabs")).toBe("closed");
  });

  it("Given a recent answer, When asked again within a minute, Then the API is not asked again; after the TTL it is", async () => {
    let clock = 0;
    const fetch = vi.fn(async () => json({ everyone: [], members: [] }));
    const launched = createLaunchedFeatures({ origin: "http://api", fetch, now: () => clock });
    await launched();
    clock = 59_000;
    await launched();
    expect(fetch).toHaveBeenCalledTimes(1);
    clock = 61_000;
    await launched();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("Given the API is down or answers garbage, When asked, Then null (the proxy answers 503) and nothing is cached", async () => {
    const fetch = vi.fn(async () => json({}, 500));
    const launched = createLaunchedFeatures({ origin: "http://api", fetch });
    expect(await launched()).toBeNull();
    expect(launchOf(await launched(), "notebook")).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(await createLaunchedFeatures({ origin: "http://api", fetch: async () => json({ everyone: "x" }) })()).toBeNull();
    expect(await createLaunchedFeatures({ origin: "http://api", fetch: async () => { throw new Error("timeout"); } })()).toBeNull();
  });

  it("Given a real session, When gating, Then the launch state is not asked; guests, expired sessions and view-as are", () => {
    expect(needsLaunch({ state: "valid", tier: "MEMBER", bypass: false })).toBe(false);
    expect(needsLaunch({ state: "unavailable" })).toBe(false);
    expect(needsLaunch(null)).toBe(true);
    expect(needsLaunch({ state: "invalid" })).toBe(true);
    expect(needsLaunch(applyViewAs({ state: "valid", tier: "PRO", bypass: true }, "member"))).toBe(true);
  });
});
