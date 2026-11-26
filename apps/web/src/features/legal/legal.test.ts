import { describe, expect, it } from "vitest";
import { isGated } from "../access/gate";
import { CONTACT_EMAIL, LEGAL_PATHS, legalDoc, legalLabels } from "./content";

// Điều khoản và Quyền riêng tư phải đọc được trước khi tạo tài khoản (link từ màn đăng ký, đăng nhập và chân trang).
describe("legal pages", () => {
  it("Given the terms and privacy paths in either language, Then they are not gated", () => {
    for (const path of Object.values(LEGAL_PATHS)) {
      expect(isGated(path)).toBe(false);
      expect(isGated(`/en${path}`)).toBe(false);
    }
  });

  it("Given both languages, Then each page has a title, the same update date and a body with sections", () => {
    for (const kind of ["terms", "privacy"] as const) {
      const vi = legalDoc("vi", kind);
      const en = legalDoc("en", kind);
      expect(vi.updated).toBe("Cập nhật: 26/11/2026");
      expect(en.updated).toContain("26 November 2026");
      expect(vi.body.match(/^## /gm)?.length).toBe(en.body.match(/^## /gm)?.length);
    }
  });

  it("Given the contact address from the About page, Then the privacy page links to it", () => {
    expect(CONTACT_EMAIL).toMatch(/@/);
    expect(legalDoc("vi", "privacy").body).toContain(`mailto:${CONTACT_EMAIL}`);
  });

  it("Given the privacy page, Then it names the real storage keys and cookies", () => {
    const body = legalDoc("en", "privacy").body;
    for (const key of ["vinhnq-progress", "SESSION", "XSRF-TOKEN", "sob_next", "book-reading", "RFC 8058", "Cloudflare"]) expect(body).toContain(key);
  });

  it("Given an English page, Then its internal links stay under /en", () => {
    for (const kind of ["terms", "privacy"] as const) {
      const links = [...legalDoc("en", kind).body.matchAll(/\]\((\/[^)]*)\)/g)].map((match) => match[1]);
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) expect(link.startsWith("/en/")).toBe(true);
    }
    expect(legalLabels("vi").consent.join("")).toContain("Khi tạo tài khoản, bạn đồng ý với");
  });
});

describe("community sections", () => {
  it("Given the privacy page, Then it covers comments, reports, opt-in public profiles and the leaderboard in both languages", () => {
    const vi = legalDoc("vi", "privacy").body;
    const en = legalDoc("en", "privacy").body;
    for (const text of ["## Bình luận", "Báo cáo", "mặc định riêng tư", "/leaderboard/", "/u/<tên>"]) expect(vi).toContain(text);
    for (const text of ["## Comments", "Report", "private by default", "/en/leaderboard/", "/u/<name>"]) expect(en).toContain(text);
  });

  it("Given the terms, Then they carry community rules saying the owner may remove content", () => {
    expect(legalDoc("vi", "terms").body).toContain("## Quy tắc cộng đồng");
    expect(legalDoc("vi", "terms").body).toContain("Người vận hành có thể gỡ bất kỳ nội dung nào");
    expect(legalDoc("en", "terms").body).toContain("## Community rules");
    expect(legalDoc("en", "terms").body).toContain("The operator may remove any content");
  });
});
