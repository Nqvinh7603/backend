import { describe, expect, it } from "vitest";
import { voucherBody, voucherState, type VoucherDraft } from "./voucher-form";

const draft: VoucherDraft = { code: "tet20", kind: "percent", value: "20", planCodes: [], startsAt: "", endsAt: "2027-02-20", maxRedemptions: "100" };

describe("voucher form", () => {
  it("Given a valid percent code, Then the body is uppercase, ends at the end of the day and allows one use per member", () => {
    expect(voucherBody(draft)).toEqual({ body: { code: "TET20", percentOff: 20, endsAt: "2027-02-20T23:59:59+07:00", maxRedemptions: 100, perUserLimit: 1 } });
  });

  it("Given a fixed amount for one plan, Then amountOffVnd and planCodes are sent", () => {
    expect(voucherBody({ ...draft, kind: "amount", value: "30000", planCodes: ["PRO_12M"], endsAt: "", maxRedemptions: "" })).toEqual({ body: { code: "TET20", amountOffVnd: 30000, planCodes: ["PRO_12M"], perUserLimit: 1 } });
  });

  it("Given bad input, Then the first broken rule is named", () => {
    expect(voucherBody({ ...draft, code: "AB" })).toEqual({ error: "code" });
    expect(voucherBody({ ...draft, value: "95" })).toEqual({ error: "percent" });
    expect(voucherBody({ ...draft, value: "4" })).toEqual({ error: "percent" });
    expect(voucherBody({ ...draft, kind: "amount", value: "500" })).toEqual({ error: "amount" });
    expect(voucherBody({ ...draft, startsAt: "2027-03-01" })).toEqual({ error: "window" });
    expect(voucherBody({ ...draft, maxRedemptions: "0" })).toEqual({ error: "max" });
  });

  it("Given codes in different states, Then each shows the right status", () => {
    const now = Date.parse("2026-12-05T00:00:00Z");
    const base = { active: true, startsAt: null, endsAt: null, maxRedemptions: null, redemptions: 0 };
    expect(voucherState(base, now)).toBe("active");
    expect(voucherState({ ...base, active: false }, now)).toBe("off");
    expect(voucherState({ ...base, endsAt: "2026-12-01T00:00:00Z" }, now)).toBe("expired");
    expect(voucherState({ ...base, maxRedemptions: 3, redemptions: 3 }, now)).toBe("usedUp");
    expect(voucherState({ ...base, startsAt: "2027-01-01T00:00:00Z" }, now)).toBe("scheduled");
  });
});
