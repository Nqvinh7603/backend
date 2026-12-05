import { describe, expect, it } from "vitest";
import { bannerText, isBannerVisible, isSafeLink, localizedLink, parseBanner, type SiteBanner } from "./banner";

const banner: SiteBanner = { id: 7, textVi: "Tết: giảm 20% Pro", textEn: "Tet: 20% off Pro", link: "/me/pro/?voucher=TET20", startsAt: "2026-12-01T00:00:00Z", endsAt: "2026-12-31T00:00:00Z" };
const now = Date.parse("2026-12-05T00:00:00Z");

describe("site banner visibility", () => {
  it("Given an active banner not dismissed, Then it shows", () => {
    expect(isBannerVisible(banner, null, now)).toBe(true);
  });

  it("Given the same banner id was dismissed in this browser, Then it hides; a new banner shows again", () => {
    expect(isBannerVisible(banner, "7", now)).toBe(false);
    expect(isBannerVisible({ ...banner, id: 8 }, "7", now)).toBe(true);
  });

  it("Given a cached banner outside its window, Then it hides", () => {
    expect(isBannerVisible(banner, null, Date.parse("2026-12-31T00:00:00Z"))).toBe(false);
    expect(isBannerVisible(banner, null, Date.parse("2026-11-30T00:00:00Z"))).toBe(false);
  });

  it("Given no banner or empty text, Then nothing shows", () => {
    expect(isBannerVisible(null, null, now)).toBe(false);
    expect(isBannerVisible({ ...banner, textVi: " ", textEn: "" }, null, now)).toBe(false);
  });

  it("Given a locale, Then the matching text is used", () => {
    expect(bannerText(banner, "en")).toBe("Tet: 20% off Pro");
    expect(bannerText(banner, "vi")).toBe("Tết: giảm 20% Pro");
  });
});

describe("banner link", () => {
  it("Given a relative path, Then it is safe", () => {
    expect(isSafeLink("/me/pro/?voucher=TET20")).toBe(true);
  });

  it("Given absolute, protocol-relative or script links, Then they are refused", () => {
    for (const link of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "me/pro", "/a b", null, ""]) expect(isSafeLink(link)).toBe(false);
  });

  it("Given an English page, Then the link gets the /en prefix once", () => {
    expect(localizedLink("en", "/me/pro/?voucher=TET20")).toBe("/en/me/pro/?voucher=TET20");
    expect(localizedLink("en", "/en/pro/")).toBe("/en/pro/");
    expect(localizedLink("vi", "/pro/")).toBe("/pro/");
  });

  it("Given a malformed API body, Then it is treated as no banner", () => {
    expect(parseBanner({ id: "x" })).toBeNull();
    expect(parseBanner(null)).toBeNull();
    expect(parseBanner({ id: 1, textVi: "a", textEn: "b" })).toEqual({ id: 1, textVi: "a", textEn: "b", link: null, startsAt: null, endsAt: null });
  });
});
