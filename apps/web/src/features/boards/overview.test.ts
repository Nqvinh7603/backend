import { describe, expect, it } from "vitest";
import { dayMonth, daysUntil, dueText, dueTone, openedText } from "./overview";

const today = "2026-12-08";

describe("dueText / dueTone (Sắp đến hạn strip)", () => {
  it("given a past due date, then overdue N days in red, singular in en", () => {
    expect(dueText("2026-12-06", today, "vi")).toBe("Quá hạn 2 ngày");
    expect(dueText("2026-12-06", today, "en")).toBe("Overdue 2 days");
    expect(dueText("2026-12-07", today, "en")).toBe("Overdue 1 day");
    expect(dueTone("2026-12-07", today)).toBe("overdue");
  });

  it("given today or tomorrow, then words and amber", () => {
    expect(dueText(today, today, "vi")).toBe("Hôm nay");
    expect(dueText("2026-12-09", today, "en")).toBe("Tomorrow");
    expect(dueTone(today, today)).toBe("soon");
    expect(dueTone("2026-12-09", today)).toBe("soon");
  });

  it("given a later date, then day/month and neutral, across a month boundary", () => {
    expect(dueText("2026-12-12", today, "vi")).toBe("12/12");
    expect(dueText("2026-12-12", today, "en")).toBe("Dec 12");
    expect(dueTone("2026-12-12", today)).toBe("later");
    expect(daysUntil("2027-01-02", "2026-12-30")).toBe(3);
    expect(dayMonth("2027-01-02", "vi")).toBe("02/01");
  });
});

describe("openedText (tile footer)", () => {
  const at = (day: string) => new Date(`${day}T12:00:00`).toISOString();
  it("given never opened, then says so", () => {
    expect(openedText(null, today, "vi")).toBe("Chưa mở");
    expect(openedText(null, today, "en")).toBe("Not opened yet");
  });
  it("given recent opens, then today / yesterday / days / weeks / months", () => {
    expect(openedText(at(today), today, "vi")).toBe("Mở hôm nay");
    expect(openedText(at("2026-12-07"), today, "en")).toBe("Opened yesterday");
    expect(openedText(at("2026-12-05"), today, "vi")).toBe("Mở 3 ngày trước");
    expect(openedText(at("2026-11-24"), today, "vi")).toBe("Mở 2 tuần trước");
    expect(openedText(at("2026-09-01"), today, "en")).toBe("Opened 3 months ago");
  });
  it("given a clock slightly ahead (opened 'tomorrow'), then today, never negative", () => {
    expect(openedText(at("2026-12-09"), today, "vi")).toBe("Mở hôm nay");
  });
});
