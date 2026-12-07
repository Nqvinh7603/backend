import { describe, expect, it } from "vitest";
import { formatProLastDay, proLastMoment } from "./pro-expiry";

describe("formatProLastDay", () => {
  it("given an admin grant ending at 15/03 00:00 Vietnam time, when formatting, then shows the inclusive last day 14/03", () => {
    expect(formatProLastDay("vi", "2027-03-14T17:00:00Z")).toBe("14/03/2027");
    expect(formatProLastDay("vi", "2027-03-14T17:00:00Z", { day: "2-digit", month: "2-digit" })).toBe("14-03");
    expect(formatProLastDay("en", "2027-03-14T17:00:00Z", { day: "numeric", month: "short", year: "numeric" })).toBe("Mar 14, 2027");
  });

  it("given a payment ending mid-day, when formatting, then the same Vietnam day (minus one second changes nothing)", () => {
    expect(formatProLastDay("vi", "2027-01-06T03:23:00Z")).toBe("06/01/2027");
  });

  it("given an end just after Vietnam midnight, when formatting, then that day still counts", () => {
    expect(formatProLastDay("vi", "2027-03-14T17:00:01Z")).toBe("15/03/2027");
  });

  it("given a UTC-midnight end, when formatting, then the Vietnam day of the second before (07:00 VN is that day)", () => {
    expect(formatProLastDay("vi", "2027-03-15T00:00:00Z")).toBe("15/03/2027");
  });

  it("given a malformed value, when formatting, then returns it unchanged and the moment is null", () => {
    expect(formatProLastDay("vi", "soon")).toBe("soon");
    expect(proLastMoment("soon")).toBeNull();
  });
});
