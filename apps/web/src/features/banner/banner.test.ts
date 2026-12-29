import { describe, expect, it } from "vitest";
import { viewAsUser, type CurrentUser } from "@/features/auth/current-user";
import { BANNER_AUDIENCE_KEY, BANNER_DISMISS_KEY, BANNER_HEAD_SCRIPT, bannerAudienceOf, bannerDismissCss, bannerText, findAudienceConflict, formatCountdown, isBannerVisible, isSafeLink, localizedLink, parseBanner, parseBanners, splitOnCode, voucherCode, windowsOverlap, type SiteBanner } from "./banner";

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
    expect(parseBanner({ id: 1, textVi: "a", textEn: "b" })).toEqual({ id: 1, textVi: "a", textEn: "b", link: null, startsAt: null, endsAt: null, audiences: ["GUEST", "FREE", "PRO", "MAX"] });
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

  it("Given 3–7 days left, Then whole days, floored", () => {
    expect(formatCountdown(end, at("2026-12-06T10:00:00Z"), "vi")).toBe("còn 6 ngày");
    expect(formatCountdown(end, at("2026-12-08T15:00:00Z"), "en")).toBe("4 days left");
  });

  it("Given under 3 days, Then days and a padded clock", () => {
    expect(formatCountdown(end, at("2026-12-10T12:47:50Z"), "vi")).toBe("còn 2 ngày 04:12:09");
    expect(formatCountdown(end, at("2026-12-11T12:47:50Z"), "en")).toBe("1d 04:12:09 left");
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

describe("banner per audience", () => {
  const guest: SiteBanner = { id: 2, textVi: "Đăng ký", textEn: "Sign up", audiences: ["GUEST"] };
  const free: SiteBanner = { id: 3, textVi: "Pro 39k mã RAMAT", textEn: "Pro 39k code RAMAT", audiences: ["FREE"] };
  const user = (patch: Partial<CurrentUser>): CurrentUser => ({ id: 9, email: "a@b.c", permissions: [], tier: "MEMBER", ...patch });

  // Lần vẽ đầu: script trong <head> đặt thuộc tính trên <html> theo localStorage, CSS chỉ hiện banner khớp (không xô trang).
  const runHeadScript = (stored: Record<string, string>, throws = false) => {
    const dataset: Record<string, string> = {};
    const localStorage = { getItem: (key: string) => { if (throws) throw new Error("blocked"); return stored[key] ?? null; } };
    new Function("document", "localStorage", BANNER_HEAD_SCRIPT)({ documentElement: { dataset } }, localStorage);
    return dataset;
  };

  it("Given a first visit, When the head script runs, Then the guest banner is assumed and nothing is dismissed", () => {
    expect(runHeadScript({})).toEqual({ bannerAudience: "GUEST" });
  });

  it("Given the last /api/me said PRO and banner 4 was dismissed, When the head script runs, Then <html> carries both before first paint", () => {
    expect(runHeadScript({ [BANNER_AUDIENCE_KEY]: "PRO", [BANNER_DISMISS_KEY]: "4" })).toEqual({ bannerAudience: "PRO", bannerDismissed: "4" });
  });

  it("Given a junk audience or blocked localStorage, When the head script runs, Then it falls back to guest or leaves <html> alone without throwing", () => {
    expect(runHeadScript({ [BANNER_AUDIENCE_KEY]: "ADMIN" }).bannerAudience).toBe("GUEST");
    expect(runHeadScript({}, true)).toEqual({});
  });

  it("Given banners, Then one dismiss rule per id hides exactly that banner", () => {
    expect(bannerDismissCss([guest, free])).toBe('html[data-banner-dismissed="2"] [data-banner-id="2"]{display:none!important}html[data-banner-dismissed="3"] [data-banner-id="3"]{display:none!important}');
    expect(bannerDismissCss([])).toBe("");
  });

  it("Given /api/me, Then guest → GUEST, member or expired Pro → FREE, Pro → PRO, Max (incl. lifetime) → MAX", () => {
    expect(bannerAudienceOf(null)).toBe("GUEST");
    expect(bannerAudienceOf(user({ tier: "MEMBER" }))).toBe("FREE");
    expect(bannerAudienceOf(user({ tier: "PRO" }))).toBe("PRO");
    expect(bannerAudienceOf(user({ tier: "PRO", max: true }))).toBe("MAX");
    expect(bannerAudienceOf(user({ tier: "PRO", max: true, proExpiresAt: null }))).toBe("MAX");
  });

  it("Given the owner views as each role, Then the audience follows that role; without view-as staff count as MAX", () => {
    const owner = user({ tier: "PRO", bypass: true, max: true, role: "OWNER", permissions: ["settings.manage"] });
    expect(bannerAudienceOf(viewAsUser(owner, "guest"))).toBe("GUEST");
    expect(bannerAudienceOf(viewAsUser(owner, "member"))).toBe("FREE");
    expect(bannerAudienceOf(viewAsUser(owner, "pro"))).toBe("PRO");
    expect(bannerAudienceOf(viewAsUser(owner, "max"))).toBe("MAX");
    expect(bannerAudienceOf(viewAsUser(owner, null))).toBe("MAX");
  });

  it("Given an API body with banners, Then each is parsed, unknown audiences dropped, malformed items skipped", () => {
    expect(parseBanners({ banners: [{ id: 1, textVi: "a", textEn: "b", audiences: ["PRO", "STAFF"] }, { id: "x" }] })).toEqual([{ id: 1, textVi: "a", textEn: "b", link: null, startsAt: null, endsAt: null, audiences: ["PRO"] }]);
    expect(parseBanners(null)).toEqual([]);
    expect(parseBanners({ banners: "nope" })).toEqual([]);
  });
});

describe("audience conflict (admin pre-check)", () => {
  const on = { id: 1, active: true, audiences: ["GUEST", "FREE"] as ("GUEST" | "FREE")[], startsAt: null, endsAt: "2026-12-20T00:00:00Z" };

  it("Given an active banner for FREE, When another active one targets FREE in an overlapping window, Then it names the banner and audience", () => {
    expect(findAudienceConflict([on], { audiences: ["FREE", "PRO"], startsAt: "2026-12-19T00:00:00Z", endsAt: null })).toEqual({ banner: on, audience: "FREE" });
  });

  it("Given disjoint audiences, touching windows, the banner itself or an inactive one, Then no conflict", () => {
    expect(findAudienceConflict([on], { audiences: ["PRO", "MAX"] })).toBeNull();
    expect(findAudienceConflict([on], { audiences: ["FREE"], startsAt: "2026-12-20T00:00:00Z" })).toBeNull();
    expect(findAudienceConflict([on], { id: 1, audiences: ["FREE"] })).toBeNull();
    expect(findAudienceConflict([{ ...on, active: false }], { audiences: ["FREE"] })).toBeNull();
  });

  it("Given open-ended windows, Then they overlap everything after or before", () => {
    expect(windowsOverlap({}, { startsAt: "2030-01-01T00:00:00Z" })).toBe(true);
    expect(windowsOverlap({ endsAt: "2026-12-01T00:00:00Z" }, { startsAt: "2026-12-02T00:00:00Z" })).toBe(false);
  });
});
