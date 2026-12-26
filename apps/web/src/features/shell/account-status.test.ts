import { describe, expect, it } from "vitest";
import type { TrialStatus } from "@/features/pro/types";
import { accountStatus, accountStatusLine, accountStatusText } from "./account-status";

const NOW = Date.parse("2026-12-05T03:00:00Z");
const trial = (remaining: number, limit = 3): TrialStatus => ({ answers: { used: limit - remaining, limit, remaining }, code: { used: 0, limit: 1, remaining: 1 }, mock: { used: 0, limit: 1, remaining: 1 } });
const text = (status: ReturnType<typeof accountStatus>, locale: "vi" | "en" = "vi") => accountStatusText(status, locale);

describe("account menu status line", () => {
  it("Given a Pro member with an expiry, Then Pro, the date in Vietnam time and days left", () => {
    const status = accountStatus({ tier: "PRO", proExpiresAt: "2027-01-03T17:30:00Z" }, null, NOW);
    expect(status).toEqual({ kind: "pro", expiresAt: "2027-01-03T17:30:00Z", daysLeft: 30 });
    expect(text(status)).toEqual({ label: "Pro", detail: "đến 04/01/2027, còn 30 ngày" });
    expect(text(status, "en")).toEqual({ label: "Pro", detail: "until Jan 4, 2027, 30 days left" });
  });

  it("Given Pro ending within the day, Then 'hết hạn hôm nay', never a negative count", () => {
    expect(accountStatus({ tier: "PRO", proExpiresAt: "2026-12-05T02:00:00Z" }, null, NOW)).toMatchObject({ daysLeft: 0 });
    expect(text(accountStatus({ tier: "PRO", proExpiresAt: "2026-12-05T02:00:00Z" }, null, NOW)).detail).toMatch(/hết hạn hôm nay$/);
  });

  it("Given a Pro Max member, Then 'Pro Max' and no date (the API date also counts the Pro that follows)", () => {
    expect(text(accountStatus({ tier: "PRO", max: true, proExpiresAt: "2027-01-03T17:30:00Z" }, null, NOW))).toEqual({ label: "Pro Max", detail: null });
  });

  it("Given lifetime Pro (no end date), Then the menu reads 'Pro, trọn đời'", () => {
    const status = accountStatus({ tier: "PRO", proExpiresAt: null }, null, NOW);
    expect(text(status)).toEqual({ label: "Pro", detail: "trọn đời" });
    expect(accountStatusLine(status, "vi")).toBe("Pro, trọn đời");
    expect(accountStatusLine(status, "en")).toBe("Pro, lifetime");
    expect(accountStatusLine(accountStatus({ tier: "PRO" }, null, NOW), "vi")).toBe("Pro, trọn đời");
  });

  it("Given a member with trial data, Then remaining/limit of today's Pro trials", () => {
    const status = accountStatus({ tier: "MEMBER" }, trial(2), NOW);
    expect(text(status)).toEqual({ label: "Thành viên", detail: "Còn 2/3 lượt thử Pro hôm nay" });
    expect(text(status, "en")).toEqual({ label: "Member", detail: "2/3 Pro trials left today" });
  });

  it("Given a member who used every trial, Then says none left", () => {
    expect(text(accountStatus({ tier: "MEMBER" }, trial(0), NOW)).detail).toBe("Hết lượt thử Pro hôm nay");
  });

  it("Given a member and no trial data (loading, old API, error), Then only the label", () => {
    expect(text(accountStatus({ tier: "MEMBER" }, undefined, NOW))).toEqual({ label: "Thành viên", detail: null });
    expect(text(accountStatus({}, null, NOW))).toEqual({ label: "Thành viên", detail: null });
  });

  it("Given staff (bypass), Then 'Quản trị' even when the tier is PRO", () => {
    expect(text(accountStatus({ tier: "PRO", bypass: true, max: true, proExpiresAt: "2027-01-03T17:30:00Z" }, null, NOW))).toEqual({ label: "Quản trị", detail: null });
  });
});
