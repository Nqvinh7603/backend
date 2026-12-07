import { describe, expect, it } from "vitest";
import { isOfferCardVisible, offerCopy, offerLockLine, parseOffer, type LaunchOffer } from "./offer";

const NOW = Date.parse("2026-12-07T10:00:00+07:00");
const ramat: LaunchOffer = { key: "voucher:RAMAT", code: "RAMAT", planCode: "PRO_3M", months: 3, priceVnd: 39000, regularVnd: 79000, endsAt: "2026-12-12T17:00:00Z", daysLeft: 6, card: true };

describe("Pro offer card", () => {
  it("Given a trial user without Pro and an active promo, Then the card shows price, plan, days left and the code", () => {
    expect(isOfferCardVisible(ramat, null, NOW)).toBe(true);
    const copy = offerCopy("vi", ramat);
    expect(copy.title).toBe("Ưu đãi 39.000đ / 3 tháng Pro còn 6 ngày");
    expect(copy.detail).toBe("Mã RAMAT, giá thường 79.000đ.");
    expect(offerCopy("en", { ...ramat, daysLeft: 1 }).title).toBe("39.000đ for 3 months of Pro, last day");
  });

  it("Given a member who never tried Pro (server says no card), Then no card", () => {
    expect(isOfferCardVisible({ ...ramat, card: false }, null, NOW)).toBe(false);
  });

  it("Given a Pro member or no promo (API answers 204), Then no card", () => {
    expect(parseOffer(undefined)).toBeNull();
    expect(parseOffer("")).toBeNull();
    expect(isOfferCardVisible(parseOffer(null), null, NOW)).toBe(false);
  });

  it("Given the promo expired since the page loaded, Then no card", () => {
    expect(isOfferCardVisible(ramat, null, Date.parse("2026-12-13T00:00:01+07:00"))).toBe(false);
  });

  it("Given the card was dismissed for this offer, Then hidden; a new offer key shows again", () => {
    expect(isOfferCardVisible(ramat, "voucher:RAMAT", NOW)).toBe(false);
    expect(isOfferCardVisible({ ...ramat, key: "voucher:TET20" }, "voucher:RAMAT", NOW)).toBe(true);
  });

  it("Given a promo without a code or an end date, Then the copy has no code and no days", () => {
    const promo = { ...ramat, key: "promo:PRO_3M:open", code: null, endsAt: null, daysLeft: null };
    expect(offerCopy("vi", promo)).toMatchObject({ title: "Ưu đãi 39.000đ / 3 tháng Pro", detail: "Giá thường 79.000đ." });
    expect(offerLockLine("vi", promo)).toBeNull();
  });

  it("Given an active promo with an end date, Then the Pro lock shows the days left next to the price", () => {
    expect(offerLockLine("vi", ramat)).toBe("39.000đ / 3 tháng Pro, còn 6 ngày");
    expect(offerLockLine("en", ramat)).toBe("39.000đ for 3 months of Pro, 6 days left");
    expect(offerLockLine("vi", null)).toBeNull();
  });

  it("Given a malformed API body, Then it is ignored", () => {
    expect(parseOffer({ key: "x" })).toBeNull();
    expect(parseOffer({ ...ramat, card: "yes" })?.card).toBe(false);
  });
});
