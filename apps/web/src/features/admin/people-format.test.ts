import { describe, expect, it } from "vitest";
import { formatDay, isPeopleTab, lastActiveDay, peopleRequest, tabCount } from "./people-format";

describe("peopleRequest", () => {
  const base = { tab: "people" as const, query: "", role: "all", status: "all", size: "all" as const, page: 1 };

  it("Given the All tab and no size chosen, Then one batch of 1000 without a filter", () => {
    expect(peopleRequest(base).toString()).toBe("size=1000");
  });

  it("Given a tab, a search, role, status and a numbered page, Then every parameter", () => {
    const request = peopleRequest({ ...base, tab: "peoplePro", query: "  an ", role: "EDITOR", status: "DISABLED", size: 200, page: 3 });
    expect(Object.fromEntries(request)).toEqual({ filter: "pro", query: "an", role: "EDITOR", status: "DISABLED", size: "200", offset: "400" });
  });

  it("Given counts from the new API, Then the email tab shows the consented count; an old API falls back to newsletter", () => {
    expect(tabCount({ all: 9, pro: 2, newsletter: 3, admins: 1, consented: 5 }, "peopleNewsletter")).toBe(5);
    expect(tabCount({ all: 9, pro: 2, newsletter: 3, admins: 1 }, "peopleNewsletter")).toBe(3);
    expect(tabCount({ all: 9, pro: 2, newsletter: 3, admins: 1 }, "peoplePro")).toBe(2);
  });

  it("Maps each people tab to its API filter", () => {
    expect(peopleRequest({ ...base, tab: "peopleNewsletter" }).get("filter")).toBe("newsletter");
    expect(peopleRequest({ ...base, tab: "peopleAdmins" }).get("filter")).toBe("admins");
  });
});

describe("isPeopleTab", () => {
  it("Given the four table tabs, Then true; Invites and Roles keep their own panels", () => {
    expect(["people", "peoplePro", "peopleNewsletter", "peopleAdmins"].every(isPeopleTab)).toBe(true);
    expect(isPeopleTab("invites")).toBe(false);
    expect(isPeopleTab("roles")).toBe(false);
  });
});

describe("lastActiveDay", () => {
  it("Given a sign-in and a study day, Then the later one", () => {
    expect(lastActiveDay({ lastLoginAt: "2026-12-01T08:00:00Z", lastActiveDay: "2026-12-04" })).toBe("2026-12-04");
    expect(lastActiveDay({ lastLoginAt: "2026-12-05T08:00:00Z", lastActiveDay: "2026-12-04" })).toBe("2026-12-05");
  });
  it("Given only one or neither, Then that one or null", () => {
    expect(lastActiveDay({ lastLoginAt: null, lastActiveDay: "2026-11-30" })).toBe("2026-11-30");
    expect(lastActiveDay({ lastLoginAt: "2026-11-02T00:00:00Z" })).toBe("2026-11-02");
    expect(lastActiveDay({})).toBeNull();
  });
});

describe("formatDay", () => {
  it("Given a plain date, Then that local day, not the day before", () => {
    expect(formatDay("en", "2026-12-05")).toBe("Dec 5, 2026");
  });
  it("Given nothing, Then null", () => {
    expect(formatDay("vi", null)).toBeNull();
  });
});
