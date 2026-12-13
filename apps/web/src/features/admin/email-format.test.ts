import { describe, expect, it } from "vitest";
import { audienceForType, audienceSources, barHeights, consentRateLabel, campaignsRequest, isoToVnLocal, logRequest, progressOf, readCampaignsView, readLogView, share, typeOfKind, usageLevel, vnLocalToIso } from "./email-format";

describe("usageLevel", () => {
  it("Given usage under 80%, Then ok; from 80% warn; at or over the limit full", () => {
    expect(usageLevel(79, 100)).toBe("ok");
    expect(usageLevel(80, 100)).toBe("warn");
    expect(usageLevel(2399, 3000)).toBe("ok");
    expect(usageLevel(2400, 3000)).toBe("warn");
    expect(usageLevel(60, 60)).toBe("full");
    expect(usageLevel(130, 100)).toBe("full");
  });
  it("Given a zero cap (bulk mail switched off), Then full", () => {
    expect(usageLevel(0, 0)).toBe("full");
  });
});

describe("share and barHeights", () => {
  it("Clamps a segment to 0–100% of the limit", () => {
    expect(share(25, 100)).toBe(25);
    expect(share(150, 100)).toBe(100);
    expect(share(5, 0)).toBe(0);
  });
  it("Scales weekly bars to the highest week; an empty trend stays flat", () => {
    expect(barHeights([0, 2, 4])).toEqual([0, 50, 100]);
    expect(barHeights([0, 0])).toEqual([0, 0]);
  });
});

describe("send log URL state", () => {
  const params = (query: string) => new URLSearchParams(query);
  it("Given no query, Then every type and status, 50 a page, page 1", () => {
    expect(readLogView(params(""))).toEqual({ type: "all", status: "all", size: 50, page: 1 });
    expect(logRequest(readLogView(params(""))).toString()).toBe("size=50&offset=0");
  });
  it("Given type, status, page 3 of 25, Then the API gets the filters and offset 50", () => {
    const view = readLogView(params("type=auth&status=FAILED&size=25&page=3"));
    expect(logRequest(view).toString()).toBe("type=auth&status=FAILED&size=25&offset=50");
  });
  it("Given an unknown type or status (typed by hand), Then the default", () => {
    expect(readLogView(params("type=spam&status=lost"))).toMatchObject({ type: "all", status: "all" });
  });
  it("Given size=all, Then one batch of 1000 without an offset", () => {
    expect(logRequest(readLogView(params("size=all&page=4"))).toString()).toBe("size=1000");
  });
});

describe("typeOfKind", () => {
  it("Maps outbox kinds to the automation row they belong to", () => {
    expect(typeOfKind("verify_email")).toBe("auth");
    expect(typeOfKind("new_post")).toBe("campaigns");
    expect(typeOfKind("offer")).toBe("campaigns");
    expect(typeOfKind("pro_expiring")).toBe("pro_expiring");
    expect(typeOfKind("referral_rewarded")).toBe("pro");
    expect(typeOfKind("admin_test")).toBe("test");
    expect(typeOfKind("something_new")).toBeNull();
  });
});

describe("campaigns", () => {
  it("Given filters and page 2 of 25, Then the API gets type, status and offset 25", () => {
    const view = readCampaignsView(new URLSearchParams("type=OFFER&status=SENT&page=2"));
    expect(campaignsRequest(view)).toBe("/admin/email/campaigns?type=OFFER&status=SENT&size=25&offset=25");
    expect(campaignsRequest(readCampaignsView(new URLSearchParams("size=all")))).toBe("/admin/email/campaigns?size=1000");
  });
  it("Given a schedule typed as Vietnam time, Then the same instant round-trips whatever the browser's zone", () => {
    expect(vnLocalToIso("2026-12-12T08:30")).toBe("2026-12-12T01:30:00.000Z");
    expect(isoToVnLocal("2026-12-12T01:30:00.000Z")).toBe("2026-12-12T08:30");
    expect(vnLocalToIso("12/12/2026")).toBeNull();
  });
  it("Given an offer, Then the audience is forced to members without Pro", () => {
    expect(audienceForType("OFFER", { plan: "ALL", triedPro: true })).toEqual({ plan: "FREE", triedPro: true });
    expect(audienceForType("ANNOUNCEMENT", { plan: "PRO", triedPro: false })).toEqual({ plan: "PRO", triedPro: false });
  });
  it("Progress counts sent and failed over recipients", () => {
    expect(progressOf({ recipients: 200, sent: 60, failed: 2 })).toBe(31);
    expect(progressOf({ recipients: 0, sent: 0, failed: 0 })).toBe(0);
  });
});

describe("consent audience", () => {
  const audience = { consented: 6, optedOut: 1, newThisWeek: 2, active: 175, consentRate: 6 / 175, sources: [{ source: "signup_reminder", count: 4 }, { source: "otto", count: 2 }], sources7d: [{ source: "otto", count: 2 }], sources30d: [{ source: "otto", count: 2 }, { source: "signup_reminder", count: 1 }], weekly: [] };

  it("Given consented / active members, Then the rate shows with one decimal", () => {
    expect(consentRateLabel(audience, "en-US")).toBe("3.4%");
    expect(consentRateLabel({ ...audience, active: 0, consentRate: 0 }, "en-US")).toBe("0.0%");
  });

  it("Given an old API without the rate, Then no rate is shown", () => {
    expect(consentRateLabel({ consented: 1, optedOut: 0, newThisWeek: 0, sources: [], weekly: [] }, "en-US")).toBeNull();
  });

  it("Given a period, Then the sources of that period are listed", () => {
    expect(audienceSources(audience, "7d")).toEqual([{ source: "otto", count: 2 }]);
    expect(audienceSources(audience, "30d")).toHaveLength(2);
    expect(audienceSources(audience, "all")).toBe(audience.sources);
    expect(audienceSources({ ...audience, sources7d: undefined }, "7d")).toEqual([]);
  });
});
