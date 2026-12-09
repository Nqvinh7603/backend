import { describe, expect, it } from "vitest";
import { communityLine, funnelLines, lastDays, levelTestLines, rate, type FunnelReport } from "./funnel";

describe("funnel", () => {
  it("Given counts, Then the step-to-step rate is rounded and empty steps have no rate", () => {
    expect(rate(3, 12)).toBe(25);
    expect(rate(1, 0)).toBeNull();
    expect(rate(0, undefined)).toBeNull();
  });

  it("Given today, Then 30 Vietnam days ending today, oldest first, across a month end", () => {
    const days = lastDays("2026-12-05");
    expect(days).toHaveLength(30);
    expect(days[0]).toBe("2026-11-06");
    expect(days.at(-1)).toBe("2026-12-05");
  });

  it("Given a report, Then every step in funnel order with rates, daily series and details", () => {
    const report: FunnelReport = {
      steps: [
        { event: "signup", detail: null, last7: 12, last30: 40 },
        { event: "onboarding_step", detail: null, last7: 6, last30: 10 },
        { event: "order_created", detail: null, last7: 1, last30: 2 },
      ],
      details: [
        { event: "onboarding_step", detail: "answer", last7: 6, last30: 9 },
        { event: "onboarding_step", detail: "code", last7: 1, last30: 3 },
      ],
      daily: [
        { day: "2026-12-05", event: "signup", subjects: 4 },
        { day: "2026-12-04", event: "signup", subjects: 2 },
      ],
    };
    const lines = funnelLines(report, "2026-12-05");
    expect(lines.map((line) => line.event)).toEqual(["signup", "onboarding_step", "pro_trial_used", "upsell_shown", "checkout_opened", "order_created", "checkout_qr_shown", "checkout_copied", "order_claimed", "order_confirmed"]);
    expect(lines[0]).toMatchObject({ last7: 12, last30: 40, rate7: null });
    expect(lines[0].series.slice(-2)).toEqual([2, 4]);
    expect(lines[1]).toMatchObject({ rate7: 50, rate30: 25 });
    expect(lines[1].details).toEqual([{ detail: "answer", last30: 9 }, { detail: "code", last30: 3 }]);
    expect(lines[2]).toMatchObject({ last7: 0, rate7: 0 });
    expect(lines[5]).toMatchObject({ last7: 1, rate7: null });
  });

  it("Given Discord clicks, Then a separate line with counts per placement, no rate, and nothing when there are none", () => {
    const report: FunnelReport = {
      steps: [{ event: "community_clicked", detail: null, last7: 5, last30: 9 }],
      details: [
        { event: "community_clicked", detail: "home", last7: 1, last30: 2 },
        { event: "community_clicked", detail: "footer", last7: 4, last30: 7 },
      ],
      daily: [{ day: "2026-12-08", event: "community_clicked", subjects: 3 }],
    };
    const line = communityLine(report, "2026-12-08");
    expect(line).toMatchObject({ event: "community_clicked", last7: 5, last30: 9 });
    expect(line).not.toHaveProperty("rate7");
    expect(line.details).toEqual([{ detail: "footer", last30: 7 }, { detail: "home", last30: 2 }]);
    expect(line.series.at(-1)).toBe(3);
    expect(funnelLines(report, "2026-12-08").map((item) => item.event)).not.toContain("community_clicked");
    expect(communityLine({ steps: [], details: [], daily: [] }, "2026-12-08")).toMatchObject({ last7: 0, last30: 0, details: [] });
  });
});

describe("level test lines", () => {
  it("Given level test events, Then started → finished → shared → sign-ups, each rate against the step before", () => {
    const report: FunnelReport = {
      steps: [
        { event: "level_test_started", detail: null, last7: 20, last30: 40 },
        { event: "level_test_finished", detail: null, last7: 10, last30: 30 },
        { event: "level_test_shared", detail: null, last7: 2, last30: 3 },
        { event: "level_test_signup", detail: null, last7: 1, last30: 6 },
      ],
      details: [{ event: "level_test_signup", detail: "shared_link", last7: 1, last30: 5 }],
      daily: [{ day: "2026-12-09", event: "level_test_started", subjects: 7 }],
    };
    const lines = levelTestLines(report, "2026-12-09");
    expect(lines.map((line) => line.event)).toEqual(["level_test_started", "level_test_finished", "level_test_shared", "level_test_signup"]);
    expect(lines[0]).toMatchObject({ last30: 40, rate7: null, rate30: null });
    expect(lines[0].series.at(-1)).toBe(7);
    expect(lines[1]).toMatchObject({ rate7: 50, rate30: 75 });
    expect(lines[2]).toMatchObject({ rate7: 20, rate30: 10 });
    expect(lines[3]).toMatchObject({ rate7: 50, rate30: 200, details: [{ detail: "shared_link", last30: 5 }] });
  });

  it("Given no level test yet, Then four empty lines without rates", () => {
    const lines = levelTestLines({ steps: [], details: [], daily: [] }, "2026-12-09");
    expect(lines.map((line) => [line.last30, line.rate30])).toEqual([
      [0, null],
      [0, null],
      [0, null],
      [0, null],
    ]);
  });
});
