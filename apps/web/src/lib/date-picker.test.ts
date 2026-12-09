import { describe, expect, it } from "vitest";
import { formatDay, formatMonthCaption, formatRange, formatWeekdayShort, isDayAllowed, orderRange, parseDay, presetRange, toDay, weekStartsOn } from "./date-picker";

describe("parseDay / toDay", () => {
  it("round-trips yyyy-MM-dd through a local-midnight Date", () => {
    const date = parseDay("2026-12-09");
    expect(date).toBeDefined();
    expect([date!.getFullYear(), date!.getMonth(), date!.getDate(), date!.getHours()]).toEqual([2026, 11, 9, 0]);
    expect(toDay(date!)).toBe("2026-12-09");
  });

  it("rejects empty, malformed and impossible days", () => {
    for (const value of ["", null, undefined, "2026-2-1", "09/12/2026", "2026-02-30", "2026-13-01", "2026-12-09T10:00"]) {
      expect(parseDay(value)).toBeUndefined();
    }
  });
});

describe("formatDay", () => {
  it("formats vi as dd/MM/yyyy and en as MMM d, yyyy", () => {
    expect(formatDay("2026-12-09", "vi")).toBe("09/12/2026");
    expect(formatDay("2026-12-09", "en")).toBe("Dec 9, 2026");
    expect(formatDay("2027-01-31", "en")).toBe("Jan 31, 2027");
  });

  it("returns empty text for no or bad value", () => {
    expect(formatDay("", "vi")).toBe("");
    expect(formatDay("nope", "en")).toBe("");
  });
});

describe("formatRange", () => {
  it("joins both ends with an en dash", () => {
    expect(formatRange("2026-12-01", "2026-12-09", "vi")).toBe("01/12/2026 – 09/12/2026");
    expect(formatRange("2026-12-01", "2026-12-09", "en")).toBe("Dec 1, 2026 – Dec 9, 2026");
  });

  it("shows one day once and open ends with From / Until", () => {
    expect(formatRange("2026-12-09", "2026-12-09", "vi")).toBe("09/12/2026");
    expect(formatRange("2026-12-09", "", "vi")).toBe("Từ 09/12/2026");
    expect(formatRange("", "2026-12-09", "en")).toBe("Until Dec 9, 2026");
    expect(formatRange("", "", "en")).toBe("");
  });
});

describe("calendar labels", () => {
  it("captions months as 'Tháng 12, 2026' / 'December 2026'", () => {
    expect(formatMonthCaption(new Date(2026, 11, 1), "vi")).toBe("Tháng 12, 2026");
    expect(formatMonthCaption(new Date(2026, 11, 1), "en")).toBe("December 2026");
  });

  it("uses T2…T7, CN in vi and starts the week on Monday", () => {
    const monday = new Date(2026, 11, 7);
    const days = Array.from({ length: 7 }, (_, i) => formatWeekdayShort(new Date(2026, 11, 7 + i), "vi"));
    expect(monday.getDay()).toBe(1);
    expect(days).toEqual(["T2", "T3", "T4", "T5", "T6", "T7", "CN"]);
    expect(weekStartsOn("vi")).toBe(1);
    expect(weekStartsOn("en")).toBe(0);
    expect(formatWeekdayShort(monday, "en")).toBe("Mo");
  });
});

describe("presetRange", () => {
  const today = new Date(2026, 11, 9);

  it("counts today in the last N days", () => {
    expect(presetRange("today", today)).toEqual({ from: "2026-12-09", to: "2026-12-09" });
    expect(presetRange("last7", today)).toEqual({ from: "2026-12-03", to: "2026-12-09" });
    expect(presetRange("last30", today)).toEqual({ from: "2026-11-10", to: "2026-12-09" });
  });

  it("covers whole calendar months", () => {
    expect(presetRange("thisMonth", today)).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(presetRange("lastMonth", today)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
  });

  it("crosses year and leap-month boundaries", () => {
    expect(presetRange("lastMonth", new Date(2027, 0, 15))).toEqual({ from: "2026-12-01", to: "2026-12-31" });
    expect(presetRange("thisMonth", new Date(2028, 1, 10))).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    expect(presetRange("last7", new Date(2027, 0, 3))).toEqual({ from: "2026-12-28", to: "2027-01-03" });
  });
});

describe("orderRange / isDayAllowed", () => {
  it("puts the earlier click first", () => {
    expect(orderRange("2026-12-09", "2026-12-01")).toEqual({ from: "2026-12-01", to: "2026-12-09" });
    expect(orderRange("2026-12-01", "2026-12-09")).toEqual({ from: "2026-12-01", to: "2026-12-09" });
  });

  it("checks inclusive min / max", () => {
    expect(isDayAllowed("2026-12-09", "2026-12-09", "2026-12-09")).toBe(true);
    expect(isDayAllowed("2026-12-08", "2026-12-09")).toBe(false);
    expect(isDayAllowed("2026-12-10", undefined, "2026-12-09")).toBe(false);
    expect(isDayAllowed("bad")).toBe(false);
  });
});
