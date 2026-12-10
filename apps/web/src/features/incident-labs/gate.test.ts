import { describe, expect, it } from "vitest";
import { applyViewAs } from "@/features/access/view-as";
import { isIndexable, normalizeGatePath } from "@/features/access/gate";
import { incidentLabsAccess, isIncidentLabsPath } from "./gate";

describe("Incident labs gate", () => {
  it("matches every URL form of the feature, nothing else", () => {
    for (const raw of ["/incident-labs/", "/en/incident-labs/", "/incident-labs/checkout-pool-exhaustion/", "/vi/INCIDENT-LABS/x/", "/incident-labs.rsc", "/en/incident-labs/x/index.rsc"]) {
      expect(isIncidentLabsPath(normalizeGatePath(raw)), raw).toBe(true);
    }
    for (const raw of ["/incident/", "/interview/incident-labs-x/", "/incident-labsx/", "/review-pr/", "/"]) {
      expect(isIncidentLabsPath(normalizeGatePath(raw)), raw).toBe(false);
    }
  });

  it("given the owner's session (API flag on), when opened, then the page is served", () => {
    expect(incidentLabsAccess({ state: "valid", tier: "PRO", bypass: true, incidentLabs: true })).toBe("open");
  });

  it("given a guest, a member, a Pro, an admin or a Review PR-only session, when opened, then 404", () => {
    expect(incidentLabsAccess(null)).toBe("not_found");
    expect(incidentLabsAccess({ state: "invalid" })).toBe("not_found");
    expect(incidentLabsAccess({ state: "valid", tier: "MEMBER", bypass: false })).toBe("not_found");
    expect(incidentLabsAccess({ state: "valid", tier: "PRO", bypass: false })).toBe("not_found");
    expect(incidentLabsAccess({ state: "valid", tier: "PRO", bypass: true })).toBe("not_found");
    expect(incidentLabsAccess({ state: "valid", tier: "PRO", bypass: true, reviewPr: true })).toBe("not_found");
  });

  it("given the owner viewing as another role, when opened, then 404 like that role", () => {
    const owner = { state: "valid" as const, tier: "PRO" as const, bypass: true, incidentLabs: true };
    for (const role of ["guest", "member", "pro"]) {
      expect(incidentLabsAccess(applyViewAs(owner, role)), role).toBe("not_found");
    }
  });

  it("given the session check is down, when opened, then 503 rather than a guess", () => {
    expect(incidentLabsAccess({ state: "unavailable" })).toBe("unavailable");
  });

  it("is never indexed (noindex, not in the sitemap)", () => {
    expect(isIndexable("/incident-labs/")).toBe(false);
    expect(isIndexable("/incident-labs/checkout-pool-exhaustion/")).toBe(false);
  });
});
