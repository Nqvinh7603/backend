import { describe, expect, it } from "vitest";
import { hoursLeft } from "./deal";
import { expiryCopy, expiryDate } from "./expiry-offer";
import { offerLockLine, parseOffer } from "./offer";

const note = { stage: "OFFER" as const, proEndsAt: "2026-12-15T03:00:00Z", offerEndsAt: "2026-12-17T03:00:00Z", priceVnd: 79000, regularVnd: 109000, months: 3 };

describe("trial-expiry offer copy", () => {
  it("given the offer, then the owner's line with the price in k and the regular price", () => {
    const copy = expiryCopy("vi", note);
    expect(copy.offer).toBe("Ưu đãi riêng cho bạn: Pro 3 tháng 79k, còn");
    expect(copy.offerBody).toContain("79.000đ thay vì 109.000đ");
  });

  it("given the reminder, then the Vietnam end date and the 48-hour promise", () => {
    expect(expiryCopy("vi", { ...note, stage: "REMINDER" }).reminder).toBe("Pro dùng thử hết hạn ngày 15/12, sau đó bạn có 48 giờ để giữ Pro 3 tháng giá 79k.");
    // Ends at 00:00 Vietnam time: the last day with Pro is the day before.
    expect(expiryDate("vi", "2026-12-15T17:00:00Z")).toBe("15/12");
  });

  it("given time left, then total hours and minutes", () => {
    expect(hoursLeft((47 * 60 + 5) * 60_000 + 30_000)).toBe("47:05");
    expect(hoursLeft(-1)).toBe("00:00");
  });

  it("given the personal offer from the API, then it is parsed with its stage and never feeds the lock line as a reminder", () => {
    const offer = parseOffer({ key: "expiry:reminder:1", planCode: "PRO_3M", months: 3, priceVnd: 79000, regularVnd: 109000, endsAt: note.offerEndsAt, daysLeft: 3, card: true, stage: "REMINDER", proEndsAt: note.proEndsAt });
    expect(offer?.stage).toBe("REMINDER");
    expect(offer?.proEndsAt).toBe(note.proEndsAt);
    expect(offerLockLine("vi", offer)).toBeNull();
    expect(offerLockLine("vi", offer && { ...offer, stage: "OFFER" })).not.toBeNull();
  });
});
