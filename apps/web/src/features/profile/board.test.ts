import { describe, expect, it } from "vitest";
import { boardName, isViewer, standingOn } from "./board";
import type { MyLeaderboard } from "./types";

const alias = (code: string) => `Học viên #${code}`;

describe("boardName", () => {
  it("Given a public profile, When named, Then its name (or username) shows", () => {
    expect(boardName({ username: "vinh", name: "Vinh" }, alias)).toBe("Vinh");
    expect(boardName({ username: "vinh", name: null }, alias)).toBe("vinh");
  });

  it("Given an anonymous row, When named, Then only the alias shows, never a name", () => {
    expect(boardName({ alias: "K7Q2MX", name: "Leaked" }, alias)).toBe("Học viên #K7Q2MX");
  });
});

describe("isViewer", () => {
  it("Given the viewer's own anonymous row, Then it matches by alias", () => {
    expect(isViewer({ alias: "K7Q2MX" }, { alias: "K7Q2MX" })).toBe(true);
    expect(isViewer({ alias: "AAAAAA" }, { alias: "K7Q2MX" })).toBe(false);
  });

  it("Given a named row, Then it matches by username only (an alias never matches a named row)", () => {
    expect(isViewer({ username: "vinh" }, { alias: "K7Q2MX", username: "vinh" })).toBe(true);
    expect(isViewer({ username: "vinh" }, { alias: "K7Q2MX" })).toBe(false);
  });

  it("Given a guest, Then no row is theirs", () => {
    expect(isViewer({ alias: "K7Q2MX" }, null)).toBe(false);
    expect(isViewer({}, { alias: null })).toBe(false);
  });
});

describe("standingOn", () => {
  const me: MyLeaderboard = { alias: "K7Q2MX", hidden: false, standings: [{ period: "ALL", metric: "STREAK", position: 31, rank: 30, value: 12 }] };

  it("Given standings, When a board is asked, Then the matching one or null", () => {
    expect(standingOn(me, "all", "streak")?.rank).toBe(30);
    expect(standingOn(me, "week", "streak")).toBeNull();
    expect(standingOn(null, "all", "streak")).toBeNull();
  });
});
