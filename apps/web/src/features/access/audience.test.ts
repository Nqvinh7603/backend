import { describe, expect, it } from "vitest";
import { AUDIENCES, GUEST, includes, isAudience, viewerOf, widens, type Viewer } from "./audience";

const seen = (viewer: Viewer) => AUDIENCES.filter((audience) => includes(audience, viewer));

describe("audience (mirror of Audience.java)", () => {
  it("Given each kind of viewer, Then only the audiences wide enough include them", () => {
    expect(seen(GUEST)).toEqual(["EVERYONE"]);
    expect(seen(viewerOf({ permissions: [], tier: "MEMBER" }))).toEqual(["MEMBER", "EVERYONE"]);
    expect(seen(viewerOf({ permissions: [], tier: "PRO" }))).toEqual(["PRO", "MEMBER", "EVERYONE"]);
    expect(seen(viewerOf({ permissions: ["users.read"], role: "ADMIN" }))).toEqual(["STAFF", "MAX", "PRO", "MEMBER", "EVERYONE"]);
    expect(seen(viewerOf({ permissions: ["users.read"], role: "OWNER" }))).toEqual(["OWNER", "STAFF", "MAX", "PRO", "MEMBER", "EVERYONE"]);
  });

  it("Given a move to a wider audience, Then it widens; narrower or same does not", () => {
    expect(widens("OWNER", "EVERYONE")).toBe(true);
    expect(widens("EVERYONE", "MEMBER")).toBe(false);
    expect(widens("STAFF", "STAFF")).toBe(false);
  });

  it("Only the seven known audiences are accepted", () => {
    expect(isAudience("PRO")).toBe(true);
    expect(isAudience("ADMIN")).toBe(false);
    expect(isAudience(undefined)).toBe(false);
  });
});
