import { describe, expect, it } from "vitest";
import { activationLines, communityLine, exitReasonLines, funnelLines, jdLines, lastDays, levelTestLines, mentorLines, nightShiftLines, quickTestLines, rate, type FunnelReport } from "./funnel";

describe("funnel", () => {
  it("Given exit-survey answers, Then one line per reason in a fixed order, zero when nobody chose it", () => {
    const report = { steps: [], daily: [], details: [{ event: "checkout_exit_reason", detail: "no_trust", last7: 2, last30: 5 }, { event: "checkout_left", detail: "qr", last7: 9, last30: 9 }] };
    expect(exitReasonLines(report)).toEqual([
      { reason: "expensive", last7: 0, last30: 0 },
      { reason: "not_now", last7: 0, last30: 0 },
      { reason: "no_trust", last7: 2, last30: 5 },
      { reason: "payment_error", last7: 0, last30: 0 },
      { reason: "other", last7: 0, last30: 0 },
    ]);
  });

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

  it("Given activation events, Then the onboarding steps chain from sign-up and the email clicks compare to sends", () => {
    const report: FunnelReport = {
      steps: [
        { event: "signup", detail: null, last7: 20, last30: 40 },
        { event: "welcome_shown", detail: null, last7: 18, last30: 30 },
        { event: "onboarding_done", detail: null, last7: 15, last30: 24 },
        { event: "first_card_learned", detail: null, last7: 12, last30: 20 },
        { event: "returned_day2", detail: null, last7: 6, last30: 10 },
        { event: "starter_mail_sent", detail: null, last7: 10, last30: 16 },
        { event: "starter_mail_clicked", detail: null, last7: 3, last30: 4 },
      ],
      details: [
        { event: "onboarding_done", detail: "done", last7: 12, last30: 20 },
        { event: "onboarding_done", detail: "skipped", last7: 3, last30: 4 },
      ],
      daily: [{ day: "2026-12-09", event: "returned_day2", subjects: 2 }],
    };
    const { steps, mail } = activationLines(report, "2026-12-09");
    expect(steps.map((line) => [line.event, line.last30, line.rate30])).toEqual([
      ["signup", 40, null],
      ["welcome_shown", 30, 75],
      ["onboarding_done", 24, 80],
      ["first_card_learned", 20, 83],
      ["returned_day2", 10, 50],
    ]);
    expect(steps[2].details).toEqual([{ detail: "done", last30: 20 }, { detail: "skipped", last30: 4 }]);
    expect(steps[4].series.at(-1)).toBe(2);
    expect(mail.map((line) => [line.event, line.rate30])).toEqual([["starter_mail_sent", null], ["starter_mail_clicked", 25]]);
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

  it("Given guest quick tests, Then started, finished and shared in order, each rate against the step above", () => {
    const step = (event: string, last7: number, last30: number) => ({ event, detail: null, last7, last30 });
    const lines = quickTestLines({ steps: [step("quick_test_started", 40, 80), step("quick_test_finished", 30, 40), step("quick_test_shared", 3, 10)], details: [{ event: "quick_test_finished", detail: "middle", last7: 9, last30: 12 }], daily: [] }, "2026-12-22");
    expect(lines.map((line) => [line.event, line.last7, line.rate7, line.rate30])).toEqual([
      ["quick_test_started", 40, null, null],
      ["quick_test_finished", 30, 75, 50],
      ["quick_test_shared", 3, 10, 25],
    ]);
    expect(lines[1].details).toEqual([{ detail: "middle", last30: 12 }]);
  });

  it("Given plans made from job ads, Then saved and shared are both rated against plans made", () => {
    const step = (event: string, last7: number, last30: number) => ({ event, detail: null, last7, last30 });
    const lines = jdLines({ steps: [step("jd_shared", 10, 10), step("jd_read", 50, 100), step("jd_saved", 20, 25)], details: [{ event: "jd_read", detail: "senior", last7: 5, last30: 9 }], daily: [] }, "2026-12-30");
    expect(lines.map((line) => [line.event, line.last7, line.rate7, line.rate30])).toEqual([
      ["jd_read", 50, null, null],
      ["jd_saved", 20, 40, 25],
      ["jd_shared", 10, 20, 10],
    ]);
    expect(lines[0].details).toEqual([{ detail: "senior", last30: 9 }]);
  });

  it("Given the mentor page, Then requests are rated against page views", () => {
    const step = (event: string, last7: number, last30: number) => ({ event, detail: null, last7, last30 });
    const lines = mentorLines({ steps: [step("mentor_sent", 3, 4), step("mentor_viewed", 60, 80)], details: [], daily: [] }, "2026-12-30");
    expect(lines.map((line) => [line.event, line.last7, line.rate7, line.rate30])).toEqual([
      ["mentor_viewed", 60, null, null],
      ["mentor_sent", 3, 5, 5],
    ]);
  });

  it("Given guest night shifts, Then started, finished and shared in order, apart from the quick test", () => {
    const step = (event: string, last7: number, last30: number) => ({ event, detail: null, last7, last30 });
    const lines = nightShiftLines({ steps: [step("night_shift_started", 200, 200), step("quick_test_started", 40, 80), step("night_shift_finished", 150, 150), step("night_shift_shared", 30, 30)], details: [], daily: [] }, "2026-12-25");
    expect(lines.map((line) => [line.event, line.last7, line.rate7])).toEqual([
      ["night_shift_started", 200, null],
      ["night_shift_finished", 150, 75],
      ["night_shift_shared", 30, 20],
    ]);
  });
});
