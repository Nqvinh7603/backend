import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { VerifiedLevelBadge } from "@/features/profile/verified-level-badge";
import { currentPlan, eligibilityAs, planCards } from "./scoring";
import { TierCards } from "./tier-cards";

const plansIn = (html: string) => [...html.matchAll(/data-plan="(\w+)"/g)].map((m) => m[1]);
const currentIn = (html: string) => [...html.matchAll(/data-plan="(\w+)" data-current="true"/g)].map((m) => m[1]);

describe("current plan", () => {
  it("Given an active Max, Then the plan is max even though attempts run as pro", () => {
    expect(currentPlan({ tier: "pro", max: true })).toBe("max");
  });

  it("Given Pro or Free without Max (or an older API without the field), Then the tier itself", () => {
    expect(currentPlan({ tier: "pro", max: false })).toBe("pro");
    expect(currentPlan({ tier: "free" })).toBe("free");
  });

  it("Given an admin (real eligibility says Max) viewing as a role, Then the plan shown is that role's plan", () => {
    const admin = { tier: "pro", max: true } as const;
    expect(currentPlan(eligibilityAs(admin, "max"))).toBe("max");
    expect(currentPlan(eligibilityAs(admin, "pro"))).toBe("pro");
    expect(currentPlan(eligibilityAs(admin, "member"))).toBe("free");
    expect(eligibilityAs(admin, null)).toBe(admin);
  });

  it("Given a guest (no eligibility), Then no current plan", () => {
    expect(currentPlan(null)).toBeNull();
  });

  it("Given Max not visible but the member has Max (gifted before launch), Then the Max card still shows", () => {
    expect(planCards(false, "max")).toEqual(["free", "pro", "max"]);
    expect(planCards(false, "pro")).toEqual(["free", "pro"]);
  });
});

describe("tier cards", () => {
  it("Given Max is visible, When rendered, Then three cards Miễn phí / Pro / Pro Max with the Max perks", () => {
    const html = renderToStaticMarkup(<TierCards locale="vi" maxVisible current="pro" />);
    expect(plansIn(html)).toEqual(["free", "pro", "max"]);
    expect(html).toContain("Pro Max");
    expect(html).toContain("1 lần mỗi 3 ngày, cả hai vòng");
    expect(html).toContain("Trình độ đã xác thực");
    expect(html).toContain("xl:grid-cols-3");
  });

  it("Given Max is not visible, When rendered, Then the two cards as before and no Max text", () => {
    const html = renderToStaticMarkup(<TierCards locale="en" maxVisible={false} current="free" />);
    expect(plansIn(html)).toEqual(["free", "pro"]);
    expect(html).not.toContain("Pro Max");
    expect(html).not.toContain("xl:grid-cols-3");
  });

  it("Given the viewer's plan, Then only that card is marked current (vi + en label)", () => {
    const max = renderToStaticMarkup(<TierCards locale="vi" maxVisible current="max" />);
    expect(currentIn(max)).toEqual(["max"]);
    expect(max).toContain("Gói hiện tại");
    const free = renderToStaticMarkup(<TierCards locale="en" maxVisible current="free" />);
    expect(currentIn(free)).toEqual(["free"]);
    expect(free).toContain("Current plan");
  });

  it("Given a guest after Max is launched, Then three cards and none marked current", () => {
    const html = renderToStaticMarkup(<TierCards locale="vi" maxVisible current={null} />);
    expect(plansIn(html)).toEqual(["free", "pro", "max"]);
    expect(currentIn(html)).toEqual([]);
  });

  it("Given a guest, Then no card is marked current", () => {
    const html = renderToStaticMarkup(<TierCards locale="vi" maxVisible={false} current={null} />);
    expect(currentIn(html)).toEqual([]);
    expect(html).not.toContain("Gói hiện tại");
  });
});

describe("verified level badge", () => {
  it("Given a verified level, Then the level and its date show", () => {
    const html = renderToStaticMarkup(<VerifiedLevelBadge locale="en" verified={{ level: "senior", verifiedAt: "2026-11-20T03:00:00Z" }} />);
    expect(html).toContain("Verified level");
    expect(html).toContain("Senior");
    expect(html).toContain('dateTime="2026-11-20T03:00:00Z"');
  });

  it("Given no badge from the API (no Max, or an older API), Then nothing renders", () => {
    expect(renderToStaticMarkup(<VerifiedLevelBadge locale="vi" verified={null} />)).toBe("");
    expect(renderToStaticMarkup(<VerifiedLevelBadge locale="vi" />)).toBe("");
  });
});
