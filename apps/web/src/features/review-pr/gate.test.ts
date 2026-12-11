import { describe, expect, it } from "vitest";
import { applyViewAs } from "@/features/access/view-as";
import { normalizeGatePath } from "@/features/access/gate";
import { isReviewPrListPath, isReviewPrPath, isReviewPrTabRequest, reviewPrAccess, reviewPrListHref, withoutReviewPrTab } from "./gate";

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

  it("given Review PR launched for members (or everyone), when a guest opens it, then they are sent to sign in, not 404", () => {
    expect(reviewPrAccess(null, "members")).toBe("sign_in");
    expect(reviewPrAccess({ state: "invalid" }, "members")).toBe("sign_in");
    expect(reviewPrAccess(null, "everyone")).toBe("sign_in");
  });

  it("given Review PR not launched, when a guest opens it, then 404; given the launch state is unknown, then 503", () => {
    expect(reviewPrAccess(null, "closed")).toBe("not_found");
    expect(reviewPrAccess(null, null)).toBe("unavailable");
  });

  it("given Review PR launched, when a member with the flag or the owner viewing as a member opens it, then the page is served", () => {
    expect(reviewPrAccess({ state: "valid", tier: "MEMBER", bypass: false, reviewPr: true }, "closed")).toBe("open");
    expect(reviewPrAccess(applyViewAs({ state: "valid", tier: "PRO", bypass: true, reviewPr: true }, "member"), "members")).toBe("open");
    expect(reviewPrAccess({ state: "valid", tier: "MEMBER", bypass: false }, "members")).toBe("not_found");
  });

  it("given the old list URL, then only the list (not an exercise) is redirected, to the Review PR tab of Exercises", () => {
    expect(isReviewPrListPath(normalizeGatePath("/review-pr/"))).toBe(true);
    expect(isReviewPrListPath(normalizeGatePath("/en/review-pr"))).toBe(true);
    expect(isReviewPrListPath(normalizeGatePath("/review-pr/order-list-endpoint/"))).toBe(false);
    expect(reviewPrListHref("vi")).toBe("/project/?tab=review-pr");
    expect(reviewPrListHref("en")).toBe("/en/project/?tab=review-pr");
  });

  it("given Exercises opened with ?tab=review-pr, then the proxy runs the same gate; other tabs and pages do not", () => {
    const ask = (raw: string, search: string) => isReviewPrTabRequest(normalizeGatePath(raw), new URLSearchParams(search));
    expect(ask("/project/", "tab=review-pr")).toBe(true);
    expect(ask("/en/project/", "q=x&tab=review-pr")).toBe(true);
    expect(ask("/project/", "tab=project")).toBe(false);
    expect(ask("/project/", "kind=fix-ai")).toBe(false);
    expect(ask("/project/wallet-setup/", "tab=review-pr")).toBe(false);
  });

  it("given someone the gate does not open for, then they land on Exercises without the tab and keep other filters", () => {
    expect(withoutReviewPrTab(new URLSearchParams("tab=review-pr"))).toBe("");
    expect(withoutReviewPrTab(new URLSearchParams("track=sql&tab=review-pr"))).toBe("?track=sql");
  });
});
