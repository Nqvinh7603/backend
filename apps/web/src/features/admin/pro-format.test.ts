import { describe, expect, it } from "vitest";
import { dateParam, detailEntries, formatVnd, grantDays, grantExpiry, parseProDays, questionLink, todayParam, withQuery } from "./pro-format";

describe("formatVnd", () => {
  it("Given 79000, Then 79.000đ", () => expect(formatVnd(79000)).toBe("79.000đ"));
  it("Given 199000, Then 199.000đ", () => expect(formatVnd(199000)).toBe("199.000đ"));
  it("Given 0, Then 0đ", () => expect(formatVnd(0)).toBe("0đ"));
});

describe("dateParam / todayParam", () => {
  it("keeps a YYYY-MM-DD date", () => expect(dateParam(" 2027-01-31 ")).toBe("2027-01-31"));
  it("drops empty or malformed input", () => {
    expect(dateParam("")).toBeUndefined();
    expect(dateParam("31/01/2027")).toBeUndefined();
  });
  it("formats today with zero padding", () => expect(todayParam(new Date(2026, 0, 5))).toBe("2026-01-05"));
});

describe("detailEntries", () => {
  it("Given an object, Then readable key/value pairs", () => {
    expect(detailEntries({ countries: ["VN", "SG"], distinctSessions: 5 })).toEqual([
      ["countries", "VN, SG"],
      ["distinct sessions", "5"],
    ]);
  });
  it("Given a JSON string, Then it is parsed", () => expect(detailEntries('{"count":21}')).toEqual([["count", "21"]]));
  it("Given plain text, Then it stays as one line", () => expect(detailEntries("limit 60 reached")).toEqual([["", "limit 60 reached"]]));
  it("Given nothing, Then no lines", () => {
    expect(detailEntries(null)).toEqual([]);
    expect(detailEntries("")).toEqual([]);
  });
});

describe("questionLink", () => {
  it("links a topic/slug question in Vietnamese", () => expect(questionLink("vi", "jvm/gc-roots")).toBe("/interview/jvm/gc-roots/"));
  it("links in English under /en", () => expect(questionLink("en", "jvm/gc-roots")).toBe("/en/interview/jvm/gc-roots/"));
  it("falls back to the hub for an odd key", () => expect(questionLink("vi", "weird")).toBe("/interview/"));
});

describe("withQuery", () => {
  it("drops empty values and encodes the rest", () => expect(withQuery("/admin/pro/requests", { status: "PENDING", q: "a b", cursor: null })).toBe("/admin/pro/requests?status=PENDING&q=a+b"));
  it("returns the bare path without params", () => expect(withQuery("/x", { q: "" })).toBe("/x"));
});

describe("parseProDays", () => {
  it("Given empty, Then no expiry", () => expect(parseProDays(" ")).toEqual({ ok: true, days: null }));
  it("Given 90, Then 90 days", () => expect(parseProDays("90")).toEqual({ ok: true, days: 90 }));
  it("Given 0, 1.5 or 9999, Then invalid", () => {
    expect(parseProDays("0").ok).toBe(false);
    expect(parseProDays("1.5").ok).toBe(false);
    expect(parseProDays("9999").ok).toBe(false);
  });
});

describe("grantDays", () => {
  const now = new Date(2026, 11, 7, 21, 30);
  it("Given an end 7 days ahead, Then 7", () => expect(grantDays("2026-12-14", now)).toBe(7));
  it("Given today or a past day, Then at least 1", () => {
    expect(grantDays("2026-12-07", now)).toBe(1);
    expect(grantDays("2026-12-01", now)).toBe(1);
  });
  it("Given no end date, Then null (no expiry)", () => expect(grantDays("", now)).toBeNull());
});

describe("grantExpiry", () => {
  const now = new Date(2026, 11, 29, 6, 3);
  it("Given 7 days on 29 December, Then it ends on 5 January and the mail says 7 days", () => {
    expect(grantExpiry("7", "", now)).toBe("2027-01-05");
    expect(grantDays(grantExpiry("7", "", now), now)).toBe(7);
  });
  it("Given a picked date or no end date, Then the date is kept or left empty", () => {
    expect(grantExpiry("date", "2027-02-01", now)).toBe("2027-02-01");
    expect(grantExpiry("forever", "2027-02-01", now)).toBe("");
  });
});
