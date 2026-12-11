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

  it("given incident labs launched for members, when a guest opens it, then they are sent to sign in, not 404", () => {
    expect(incidentLabsAccess(null, "members")).toBe("sign_in");
    expect(incidentLabsAccess({ state: "invalid" }, "members")).toBe("sign_in");
    expect(incidentLabsAccess(null, "everyone")).toBe("sign_in");
  });

  it("given incident labs not launched, when a guest opens it, then 404; given the launch state is unknown, then 503", () => {
    expect(incidentLabsAccess(null, "closed")).toBe("not_found");
    expect(incidentLabsAccess(null, null)).toBe("unavailable");
  });

  it("given incident labs launched, when a member with the flag or the owner viewing as a member opens it, then the page is served", () => {
    expect(incidentLabsAccess({ state: "valid", tier: "MEMBER", bypass: false, incidentLabs: true }, "closed")).toBe("open");
    expect(incidentLabsAccess(applyViewAs({ state: "valid", tier: "PRO", bypass: true, incidentLabs: true }, "member"), "members")).toBe("open");
  });

  it("is never indexed (noindex, not in the sitemap)", () => {
    expect(isIndexable("/incident-labs/")).toBe(false);
    expect(isIndexable("/incident-labs/checkout-pool-exhaustion/")).toBe(false);
  });
});
