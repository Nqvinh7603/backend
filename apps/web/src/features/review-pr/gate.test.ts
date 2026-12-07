import { describe, expect, it } from "vitest";
import { applyViewAs } from "@/features/access/view-as";
import { normalizeGatePath } from "@/features/access/gate";
import { isReviewPrPath, reviewPrAccess } from "./gate";

describe("Review PR gate", () => {
  it("matches every URL form of the feature, nothing else", () => {
    for (const raw of ["/review-pr/", "/en/review-pr/", "/review-pr/order-list-endpoint/", "/vi/REVIEW-PR/x/", "/review-pr.rsc", "/en/review-pr/x/index.rsc"]) {
      expect(isReviewPrPath(normalizeGatePath(raw)), raw).toBe(true);
    }
    for (const raw of ["/review/", "/interview/review-pr-x/", "/review-prx/", "/"]) {
      expect(isReviewPrPath(normalizeGatePath(raw)), raw).toBe(false);
    }
  });

  it("given the owner's session (API flag on), when opened, then the page is served", () => {
    expect(reviewPrAccess({ state: "valid", tier: "PRO", bypass: true, reviewPr: true })).toBe("open");
  });

  it("given a guest, a member, a Pro or an admin (no flag), when opened, then 404", () => {
    expect(reviewPrAccess(null)).toBe("not_found");
    expect(reviewPrAccess({ state: "invalid" })).toBe("not_found");
    expect(reviewPrAccess({ state: "valid", tier: "MEMBER", bypass: false })).toBe("not_found");
    expect(reviewPrAccess({ state: "valid", tier: "PRO", bypass: false })).toBe("not_found");
    expect(reviewPrAccess({ state: "valid", tier: "PRO", bypass: true })).toBe("not_found");
  });

  it("given the owner viewing as another role, when opened, then 404 like that role", () => {
    const owner = { state: "valid" as const, tier: "PRO" as const, bypass: true, reviewPr: true };
    for (const role of ["guest", "member", "pro"]) {
      expect(reviewPrAccess(applyViewAs(owner, role)), role).toBe("not_found");
    }
  });

  it("given the session check is down, when opened, then 503 rather than a guess", () => {
    expect(reviewPrAccess({ state: "unavailable" })).toBe("unavailable");
  });
});
