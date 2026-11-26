import { describe, expect, it } from "vitest";
import { normalizeUsername, usernameError } from "./username";

describe("username rules (same as the API)", () => {
  it("Given valid handles, Then they pass and are lowercased", () => {
    for (const name of ["vinh", "Vinh_Nguyen", "a-b-c", "dev2026"]) expect(usernameError(name)).toBeNull();
    expect(normalizeUsername("  Vinh ")).toBe("vinh");
  });

  it("Given bad shapes, Then username_invalid", () => {
    for (const name of ["ab", "-abc", "abc-", "a b", "a--b", "x".repeat(31), "vinh!", "đức"]) expect(usernameError(name)).toBe("username_invalid");
  });

  it("Given reserved words and prefixes, Then username_reserved", () => {
    for (const name of ["admin", "leaderboard", "user", "administrator2", "steelreed-team", "privacy"]) expect(usernameError(name)).toBe("username_reserved");
  });
});
