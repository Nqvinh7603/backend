import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ComboOption } from "./checkout";
import { apartLine, comboDeal } from "./combo";
import type { ProCombo, ProPlan } from "./types";
import type { VoucherQuote } from "./voucher";

const plans: ProPlan[] = [
  { code: "PRO_7D", name: "Pro 7 ngày", priceVnd: 19_000, months: 0, days: 7 },
  { code: "PRO_3M", name: "Pro 3 tháng", priceVnd: 109_000, months: 3 },
];
const combo = (over: Partial<ProCombo> = {}): ProCombo => ({ code: "COMBO_3M_NB_ALL", name: "Combo", priceVnd: 179_000, months: 3, separateProVnd: 109_000, separateVnd: 208_000, savingVnd: 29_000, ...over });
const quote = (finalVnd: number): VoucherQuote => ({ code: "NOEL69K", plans: [{ plan: "PRO_3M", regularVnd: 109_000, promoVnd: null, voucherVnd: finalVnd, finalVnd, applied: "voucher", error: null }] });
const card = (item: ProCombo, locale: "vi" | "en", code?: VoucherQuote) => renderToStaticMarkup(<ComboOption locale={locale} combo={item} deal={comboDeal(item, plans, code)} isActive={false} disabled={false} onPick={() => undefined} />);

describe("combo against buying the two separately", () => {
  it("Given list prices, Then the combo saves 29k", () => {
    expect(comboDeal(combo(), plans)).toEqual({ separateVnd: 208_000, savingVnd: 29_000 });
  });

  it("Given Pro at 59.000đ by itself, Then buying separately is 21.000đ cheaper", () => {
    const now = combo({ separateProVnd: 59_000, separateVnd: 158_000, savingVnd: 0 });
    expect(comboDeal(now, plans)).toEqual({ separateVnd: 158_000, savingVnd: -21_000 });
    // Mã điền sẵn chính là giá tự áp: không trừ hai lần.
    expect(comboDeal(now, plans, quote(59_000))).toEqual({ separateVnd: 158_000, savingVnd: -21_000 });
    // Trang Sổ tay không có danh sách gói.
    expect(comboDeal(now)).toEqual({ separateVnd: 158_000, savingVnd: -21_000 });
  });

  it("Given an API that still counts list prices, Then the applied code is deducted here", () => {
    expect(comboDeal(combo({ separateProVnd: undefined }), plans, quote(59_000))).toEqual({ separateVnd: 158_000, savingVnd: -21_000 });
  });

  it("Given a small discount, Then only the real saving is claimed; a code worse than the running price changes nothing", () => {
    expect(comboDeal(combo(), plans, quote(99_000))?.savingVnd).toBe(19_000);
    expect(comboDeal(combo({ separateProVnd: 59_000, separateVnd: 158_000 }), plans, quote(99_000))?.savingVnd).toBe(-21_000);
  });

  it("Given equal or unknown prices, Then nothing is claimed", () => {
    expect(apartLine(comboDeal(combo({ separateProVnd: 80_000, separateVnd: 179_000 }), plans), "vi")).toBeNull();
    expect(comboDeal(combo({ separateVnd: null }), plans)).toBeNull();
  });

  it("Given buying separately is cheaper, Then the card drops the saving and the struck price and says so", () => {
    const now = combo({ separateProVnd: 59_000, separateVnd: 158_000, savingVnd: 0 });
    const vi = card(now, "vi");
    expect(vi).toContain("Hôm nay mua rời chỉ 158.000đ, rẻ hơn 21.000đ.");
    expect(vi).not.toMatch(/Tiết kiệm|<s /);
    expect(vi).toContain("179.000đ");
    const en = card(now, "en");
    expect(en).toContain("Today the two cost 158.000đ bought separately, 21.000đ less.");
    expect(en).not.toMatch(/Save |<s /);
  });

  it("Given the combo is cheaper, Then the card shows the saving and the struck price only", () => {
    expect(card(combo(), "vi")).toMatch(/Tiết kiệm 29k.*<s [^>]*>208\.000đ/);
    expect(card(combo(), "en")).toContain("Save 29k");
    expect(card(combo(), "vi")).not.toContain("mua rời");
  });
});
