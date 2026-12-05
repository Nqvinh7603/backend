import { describe, expect, it } from "vitest";
import { bannerText, formatCountdown, isBannerVisible, isSafeLink, localizedLink, parseBanner, splitOnCode, voucherCode, type SiteBanner } from "./banner";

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

describe("voucher code", () => {
  it("Given a link with ?voucher=, Then the code is read from it", () => {
    expect(voucherCode("/me/pro/?voucher=RAMAT")).toBe("RAMAT");
    expect(voucherCode("/me/pro/?plan=3m&voucher=TET2027")).toBe("TET2027");
  });

  it("Given no, short, long, lowercase or unsafe voucher, Then there is no code", () => {
    for (const link of ["/me/pro/", "/me/pro/?voucher=ABC", "/me/pro/?voucher=ABCDEFGHIJKLMNOPQ", "/me/pro/?voucher=ramat", "/me/pro/?voucher=RA-MAT", "https://x.dev/?voucher=RAMAT", null]) expect(voucherCode(link)).toBeNull();
  });

  it("Given the code appears as a word in the text, Then the text splits around it", () => {
    expect(splitOnCode("gói 3 tháng với mã RAMAT, đến hết 12/12.", "RAMAT")).toEqual(["gói 3 tháng với mã ", ", đến hết 12/12."]);
    expect(splitOnCode("RAMAT: giảm 20%", "RAMAT")).toEqual(["", ": giảm 20%"]);
  });

  it("Given the code is missing or only part of a word, Then there is no split", () => {
    expect(splitOnCode("Ra mắt Pro", "RAMAT")).toBeNull();
    expect(splitOnCode("mã RAMATX hôm nay", "RAMAT")).toBeNull();
    expect(splitOnCode("mã RAMAT", null)).toBeNull();
  });
});

describe("countdown", () => {
  const end = "2026-12-12T16:59:59Z";
  const at = (iso: string) => Date.parse(iso);

  it("Given more than 7 days left, Then no countdown", () => {
    expect(formatCountdown(end, at("2026-12-05T00:00:00Z"), "vi")).toBeNull();
  });

  it("Given 1–7 days left, Then whole days, floored", () => {
    expect(formatCountdown(end, at("2026-12-06T10:00:00Z"), "vi")).toBe("còn 6 ngày");
    expect(formatCountdown(end, at("2026-12-11T15:00:00Z"), "en")).toBe("1 day left");
    expect(formatCountdown(end, at("2026-12-08T15:00:00Z"), "en")).toBe("4 days left");
  });

  it("Given the last day, Then a padded clock", () => {
    expect(formatCountdown(end, at("2026-12-12T04:25:03Z"), "vi")).toBe("còn 12:34:56");
    expect(formatCountdown(end, at("2026-12-12T16:59:58Z"), "en")).toBe("00:00:01 left");
  });

  it("Given it ended, no end date or a bad date, Then no countdown", () => {
    expect(formatCountdown(end, at("2026-12-12T16:59:59Z"), "vi")).toBeNull();
    expect(formatCountdown(null, 0, "vi")).toBeNull();
    expect(formatCountdown("not a date", 0, "vi")).toBeNull();
  });
});
