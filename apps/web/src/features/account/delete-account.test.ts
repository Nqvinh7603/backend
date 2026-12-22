import { describe, expect, it } from "vitest";
import { legalDoc } from "../legal/content";
import { confirmWord, deleteErrorCode, googleReauthHref, isConfirmed, isStaffRole, reauthMode } from "./delete-account";
import { deleteStrings } from "./delete-strings";

describe("self-service account deletion", () => {
  it("Given the page language, When the member types the word in any case or with accents, Then it confirms; anything else does not", () => {
    expect(confirmWord("vi")).toBe("XOA");
    expect(confirmWord("en")).toBe("DELETE");
    for (const typed of ["XOA", "xoa", " Xoá ", "XÓA"]) expect(isConfirmed(typed, "vi")).toBe(true);
    for (const typed of ["", "XOA TAI KHOAN", "DELETE"]) expect(isConfirmed(typed, "vi")).toBe(false);
    expect(isConfirmed("delete", "en")).toBe(true);
    expect(isConfirmed("XOA", "en")).toBe(false);
  });

  it("Given a password account, Then it re-authenticates with the password; a Google-only account signs in again with a fixed return path", () => {
    expect(reauthMode({ hasPassword: true })).toBe("password");
    expect(reauthMode({ hasPassword: false })).toBe("google");
    expect(reauthMode({})).toBe("google");
    expect(googleReauthHref("vi")).toBe("/api/auth/login?then=delete-account&locale=vi");
    expect(googleReauthHref("en")).toBe("/api/auth/login?then=delete-account&locale=en");
    // Created with GitHub (no Google, no password): signs in again with GitHub.
    expect(reauthMode({ hasPassword: false, hasGoogle: false })).toBe("github");
    expect(reauthMode({ hasPassword: false, hasGoogle: true })).toBe("google");
    expect(googleReauthHref("vi", "github")).toBe("/api/auth/login?then=delete-account&locale=vi&provider=github");
  });

  it("Given an owner or admin, Then the form is not offered (the API refuses with staff_account)", () => {
    expect(isStaffRole("OWNER")).toBe(true);
    expect(isStaffRole("ADMIN")).toBe(true);
    expect(isStaffRole("EDITOR")).toBe(false);
    expect(isStaffRole(undefined)).toBe(false);
  });

  it("Given an API error code, Then known codes get their own line in both languages and the rest a generic one", () => {
    for (const code of ["confirmation_mismatch", "wrong_password", "reauth_required", "staff_account", "rate_limited"]) {
      expect(deleteErrorCode(code)).toBe(code);
    }
    expect(deleteErrorCode("boom")).toBe("other");
    expect(deleteErrorCode(undefined)).toBe("other");
    for (const locale of ["vi", "en"] as const) {
      const text = deleteStrings(locale);
      expect(Object.keys(text.errors).sort()).toEqual(["confirmation_mismatch", "other", "rate_limited", "reauth_required", "staff_account", "wrong_password"]);
      // Irreversible and Pro forfeited are said up front, before any button.
      expect(`${text.lead} ${text.proNone} ${text.pro("1/1/2027")}`).toMatch(locale === "vi" ? /Không hoàn tác[\s\S]*huỷ[\s\S]*1\/1\/2027/ : /cannot be undone[\s\S]*forfeited[\s\S]*1\/1\/2027/);
      // Max time and bought notebooks are lost too, whether or not an end date is shown.
      for (const line of [text.proNone, text.pro("1/1/2027")]) expect(line).toMatch(locale === "vi" ? /Pro Max[\s\S]*sổ tay/ : /Pro Max[\s\S]*notebooks/);
    }
  });

  it("Given the privacy page, Then it describes self-service deletion, what is kept and links the delete box, in both languages", () => {
    const vi = legalDoc("vi", "privacy").body;
    const en = legalDoc("en", "privacy").body;
    for (const text of ["/me/#delete-account", "gõ XOA", "10 phút", "Thời hạn Pro, Pro Max còn lại (kể cả trọn đời) và sổ tay đã mua bị huỷ", "đơn thanh toán", "email xác nhận"]) expect(vi).toContain(text);
    for (const text of ["/en/me/#delete-account", "type DELETE", "10 minutes", "the notebooks you bought are forfeited", "payment orders", "email confirming"]) expect(en).toContain(text);
    expect(vi).not.toContain("site chưa có nút tự xoá");
    expect(en).not.toContain("no self-service delete button");
  });
});
