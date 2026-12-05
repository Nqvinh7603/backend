import { describe, expect, it } from "vitest";
import { canImpersonate, impersonationBlockedMessage, minutesLeft, msUntilNextTick } from "./impersonation";

const START = Date.parse("2026-12-05T10:00:00Z");
const EXPIRES = "2026-12-05T10:30:00Z";

describe("minutesLeft", () => {
  it("shows the full 30 minutes right after start", () => {
    expect(minutesLeft(EXPIRES, START)).toBe(30);
  });

  it("rounds up partial minutes", () => {
    expect(minutesLeft(EXPIRES, START + 59_000)).toBe(30);
    expect(minutesLeft(EXPIRES, START + 60_000)).toBe(29);
    expect(minutesLeft(EXPIRES, START + 29 * 60_000 + 1)).toBe(1);
  });

  it("is 0 at and after expiry, never negative", () => {
    expect(minutesLeft(EXPIRES, START + 30 * 60_000)).toBe(0);
    expect(minutesLeft(EXPIRES, START + 45 * 60_000)).toBe(0);
  });

  it("treats an unreadable date as expired", () => {
    expect(minutesLeft("not a date", START)).toBe(0);
  });
});

describe("msUntilNextTick", () => {
  it("waits until the displayed minute changes", () => {
    expect(msUntilNextTick(EXPIRES, START + 10_000)).toBe(50_000);
    expect(msUntilNextTick(EXPIRES, START)).toBe(60_000);
  });

  it("never spins faster than 250 ms and stops at expiry", () => {
    expect(msUntilNextTick(EXPIRES, START + 30 * 60_000 - 100)).toBe(250);
    expect(msUntilNextTick(EXPIRES, START + 30 * 60_000)).toBe(0);
  });
});

describe("canImpersonate", () => {
  const member = { id: 2, role: "MEMBER", status: "ACTIVE" };

  it("allows an active member", () => {
    expect(canImpersonate(1, member)).toBe(true);
  });

  it("rejects self, staff and disabled accounts", () => {
    expect(canImpersonate(2, member)).toBe(false);
    expect(canImpersonate(1, { ...member, role: "ADMIN" })).toBe(false);
    expect(canImpersonate(1, { ...member, role: "OWNER" })).toBe(false);
    expect(canImpersonate(1, { ...member, role: "EDITOR" })).toBe(false);
    expect(canImpersonate(1, { ...member, status: "DISABLED" })).toBe(false);
  });
});

describe("impersonationBlockedMessage", () => {
  it("follows the page language", () => {
    expect(impersonationBlockedMessage("en")).toContain("signed in as someone else");
    expect(impersonationBlockedMessage("vi")).toContain("đăng nhập hộ");
  });
});
