import { describe, expect, it } from "vitest";
import { applyViewAs, parseViewAs } from "./view-as";

const admin = { state: "valid", tier: "PRO", bypass: true } as const;
const member = { state: "valid", tier: "MEMBER", bypass: false } as const;
const pro = { state: "valid", tier: "PRO", bypass: false } as const;

describe("applyViewAs", () => {
  it("Given an admin session, When viewing as member / pro / guest, Then the session is lowered to exactly that role", () => {
    expect(applyViewAs(admin, "member")).toEqual({ state: "valid", tier: "MEMBER", bypass: false, viewAs: "member" });
    expect(applyViewAs(admin, "pro")).toEqual({ state: "valid", tier: "PRO", bypass: false, viewAs: "pro" });
    expect(applyViewAs(admin, "guest")).toEqual({ state: "invalid", viewAs: "guest" });
  });

  it("Given a non-admin session, When it sets the cookie (even to pro), Then nothing changes (never escalates)", () => {
    for (const role of ["pro", "member", "guest"]) {
      expect(applyViewAs(member, role)).toBe(member);
      expect(applyViewAs(pro, role)).toBe(pro);
    }
  });

  it("Given an invalid or unavailable session, When the cookie is set, Then the session stays as it is", () => {
    expect(applyViewAs({ state: "invalid" }, "pro")).toEqual({ state: "invalid" });
    expect(applyViewAs({ state: "unavailable" }, "member")).toEqual({ state: "unavailable" });
  });

  it("Given no cookie or an unknown value, When applied to an admin, Then the admin keeps full access", () => {
    for (const value of [undefined, null, "", "admin", "PRO", "pro "]) expect(applyViewAs(admin, value), String(value)).toBe(admin);
  });
});

describe("parseViewAs", () => {
  it("accepts only the three roles", () => {
    expect(["guest", "member", "pro", "admin", "Guest", undefined].map(parseViewAs)).toEqual(["guest", "member", "pro", null, null, null]);
  });
});
