import { describe, expect, it } from "vitest";
import { boardName, isViewer, standingOn } from "./board";
import type { MyLeaderboard } from "./types";

const alias = (code: string) => `Học viên #${code}`;

describe("boardName", () => {
  it("Given a row with a name, When named, Then the name shows (linked or not)", () => {
    expect(boardName({ username: "vinh", name: "Vinh" }, alias)).toBe("Vinh");
    expect(boardName({ name: "Vinh", alias: "K7Q2MX" }, alias)).toBe("Vinh");
    expect(boardName({ username: "vinh", name: null }, alias)).toBe("vinh");
  });

  it("Given an empty name, When named, Then only the alias shows", () => {
    expect(boardName({ alias: "K7Q2MX", name: "" }, alias)).toBe("Học viên #K7Q2MX");
  });
});

describe("isViewer", () => {
  it("Given the viewer's own row, Then it matches by alias, named or not", () => {
    expect(isViewer({ alias: "K7Q2MX", name: "Vinh" }, { alias: "K7Q2MX" })).toBe(true);
    expect(isViewer({ alias: "AAAAAA" }, { alias: "K7Q2MX" })).toBe(false);
  });

  it("Given a row without alias, Then it matches by username", () => {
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
