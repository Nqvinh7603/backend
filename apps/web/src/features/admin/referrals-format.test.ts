import { describe, expect, it } from "vitest";
import { actDenial, canApprove, canBlock, evidenceMet, isStale, readReferralsView, reasonKey, referralsPath, referralTimeline, type AdminReferral } from "./referrals-format";

const base: AdminReferral = {
  id: 7,
  referrer: { id: 1, email: "a@x.com", name: "A", rank: 10 },
  friend: { id: 2, email: "b@x.com", name: null, rank: 10 },
  status: "BLOCKED",
  reason: "same_device",
  createdAt: "2026-12-01T00:00:00Z",
  verifiedAt: "2026-12-01T01:00:00Z",
  referrerDays: 0,
  referredDays: 0,
  evidence: { items: 5, days: 2, emailVerified: true, minItems: 5, minDays: 2 },
};
const owner = { id: 99, role: "OWNER", roleRank: 100, permissions: ["users.read", "members.approve"] };

describe("referrals view", () => {
  it("Given no params, Then 'needs a look' and the API asks for REVIEW", () => {
    const view = readReferralsView(new URLSearchParams());
    expect(view).toEqual({ status: "review", query: "", paging: { size: 50, page: 1 } });
    expect(referralsPath(view)).toBe("/admin/referrals/list?status=REVIEW&page=0&size=50");
  });

  it("Given a status, a search and a page, Then all reach the API (page 0-based); unknown status falls back", () => {
    expect(referralsPath(readReferralsView(new URLSearchParams("status=BLOCKED&q= an &page=3&size=25")))).toBe("/admin/referrals/list?status=BLOCKED&page=2&size=25&q=an");
    expect(readReferralsView(new URLSearchParams("status=nope")).status).toBe("review");
    expect(referralsPath(readReferralsView(new URLSearchParams("status=all&size=all")))).toBe("/admin/referrals/list?status=ALL&page=0&size=1000");
  });
});

describe("referral rules on the web", () => {
  it("Given each status, Then only BLOCKED/EXPIRED can be approved and only PENDING blocked", () => {
    expect([canApprove(base), canBlock(base)]).toEqual([true, false]);
    expect([canApprove({ ...base, status: "EXPIRED" }), canBlock({ ...base, status: "EXPIRED" })]).toEqual([true, false]);
    expect([canApprove({ ...base, status: "PENDING" }), canBlock({ ...base, status: "PENDING" })]).toEqual([false, true]);
    expect([canApprove({ ...base, status: "REWARDED" }), canBlock({ ...base, status: "REWARDED" })]).toEqual([false, false]);
  });

  it("Given the actor, Then permission, self-dealing and rank rules mirror the API", () => {
    expect(actDenial(owner, base)).toBeNull();
    expect(actDenial({ ...owner, permissions: ["users.read"] }, base)).toBe("permission");
    expect(actDenial({ ...owner, id: 1 }, base)).toBe("self");
    expect(actDenial({ ...owner, id: 2 }, base)).toBe("self");
    expect(actDenial({ id: 50, role: "ADMIN", roleRank: 80, permissions: ["members.approve"] }, { ...base, referrer: { ...base.referrer, rank: 80 } })).toBe("rank");
  });

  it("Given known and unknown reasons, Then a label key or 'other'", () => {
    expect(reasonKey("same_device")).toBe("same_device");
    expect(reasonKey("weird")).toBe("other");
    expect(reasonKey(null)).toBeNull();
  });

  it("Given evidence, Then met only when both thresholds are reached", () => {
    expect(evidenceMet(base.evidence)).toBe(true);
    expect(evidenceMet({ ...base.evidence, days: 1 })).toBe(false);
  });

  it("Given a pending referral, Then the timeline has the 14-day deadline; an approved one shows approval, not 'rewarded'", () => {
    expect(referralTimeline({ ...base, status: "PENDING" }).map((m) => m.moment)).toEqual(["created", "verified", "deadline"]);
    expect(referralTimeline({ ...base, status: "REWARDED", rewardedAt: "2026-12-05T00:00:00Z", approvedAt: "2026-12-05T00:00:00Z" }).map((m) => m.moment)).toEqual(["created", "verified", "approved"]);
  });

  it("Given a pending referral, Then stale only after 3 days", () => {
    const now = Date.parse("2026-12-03T23:00:00Z");
    expect(isStale({ ...base, status: "PENDING" }, now)).toBe(false);
    expect(isStale({ ...base, status: "PENDING" }, Date.parse("2026-12-04T01:00:00Z"))).toBe(true);
    expect(isStale(base, Date.parse("2026-12-10T00:00:00Z"))).toBe(false);
  });
});
