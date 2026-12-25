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
    for (const kind of ["terms", "privacy", "purchase"] as const) {
      const vi = legalDoc("vi", kind);
      const en = legalDoc("en", kind);
      expect(vi.updated).toBe("Cập nhật: 25/12/2026");
      expect(en.updated).toContain("25 December 2026");
      expect(vi.body.match(/^## /gm)?.length).toBe(en.body.match(/^## /gm)?.length);
    }
  });

  it("Given the contributor program, Then the terms carry the contributor licence, credit and reward in both languages and privacy says what is stored", () => {
    const vi = legalDoc("vi", "terms").body;
    const en = legalDoc("en", "terms").body;
    for (const text of ["## Người đóng góp", "là tác giả", "quyền không độc quyền", "Đóng góp bởi", "30 ngày Pro", "2026-12-07"]) expect(vi).toContain(text);
    for (const text of ["## Contributors", "you are the author", "non-exclusive", "Contributed by", "30 days of Pro", "2026-12-07"]) expect(en).toContain(text);
    expect(legalDoc("vi", "privacy").body).toContain("phiên bản điều khoản người đóng góp");
    expect(legalDoc("en", "privacy").body).toContain("contributor terms version");
  });

  it("Given a Mentor 1:1 request, Then privacy says what is stored, what for and that it outlives the account, in both languages", () => {
    const vi = legalDoc("vi", "privacy").body;
    const en = legalDoc("en", "privacy").body;
    for (const text of ["[Mentor 1:1](/mentor/)", "mục tiêu, thời gian bạn cần, email, tài khoản nhắn tin, link hồ sơ", "chỉ để liên hệ lại với bạn", "đăng ký Mentor 1:1 bạn đã gửi"]) expect(vi).toContain(text);
    for (const text of ["[Mentor 1:1](/en/mentor/)", "your goal, when you need it, email, messaging account, profile link", "only to get back to you", "Mentor 1:1 requests you sent"]) expect(en).toContain(text);
  });

  it("Given the contact address from the About page, Then the privacy page links to it", () => {
    expect(CONTACT_EMAIL).toMatch(/@/);
    expect(legalDoc("vi", "privacy").body).toContain(`mailto:${CONTACT_EMAIL}`);
  });

  it("Given the privacy page, Then it names the real storage keys and cookies", () => {
    const body = legalDoc("en", "privacy").body;
    for (const key of ["vinhnq-progress", "SESSION", "XSRF-TOKEN", "sob_next", "sr_src", "sr_land", "sr_ret", "sr_rf", "sr_ltby", "sr_rr", "sr-banner-dismissed", "book-reading", "RFC 8058", "Cloudflare", "GitHub"]) expect(body).toContain(key);
    // The sign-up tick box is gone (22/12/2026), so the web no longer sets sr_mc; the site runs on several servers.
    for (const locale of ["vi", "en"] as const) expect(legalDoc(locale, "privacy").body).not.toMatch(/sr_mc|VPS/);
  });

  it("Given the privacy page, Then it says study, news and offer mail is sent to verified addresses and how to stop it, and promises no prior consent or monthly cap", () => {
    const vi = legalDoc("vi", "privacy").body;
    const en = legalDoc("en", "privacy").body;
    for (const text of ["email của bạn đã được xác nhận", "Bạn không cần bật mới nhận được", "ưu đãi Pro", "huỷ nhận bằng một cú bấm", "Sau khi bạn tắt, SteelReed không gửi", "Resend", "đội ngũ SteelReed"]) expect(vi).toContain(text);
    for (const text of ["your email address is verified", "You do not have to turn these on", "Pro offers", "one-click unsubscribe", "After you turn them off, SteelReed sends no more", "Resend"]) expect(en).toContain(text);
    expect(vi).not.toMatch(/đồng ý trước|email ưu đãi mỗi tháng|Rút lại đồng ý|Gmail SMTP/);
    expect(en).not.toMatch(/prior consent|offer emails a month|withdraw consent|sends email/i);
  });

  it("Given the terms, Then they cover Max, the combo and notebooks, the pause rule, early buyers with the date, real limits and automatic confirmation", () => {
    const vi = legalDoc("vi", "terms").body;
    const en = legalDoc("en", "terms").body;
    for (const text of ["Pro Max", "Combo", "Sổ tay", "tạm dừng khi Pro Max chạy", "trước 00:00 ngày 22/12/2026", "60 đáp án Pro", "200 lượt chạy code", "xác nhận tự động", "không cam kết hoàn tiền"]) expect(vi).toContain(text);
    for (const text of ["Pro Max", "combo", "notebooks", "pauses while Pro Max runs", "before 00:00 on 22 December 2026", "60 different Pro answers", "200 code runs", "confirmed automatically", "does not promise refunds"]) expect(en).toContain(text);
    expect(vi).not.toMatch(/không giới hạn/);
    expect(en).not.toMatch(/unlimited/i);
  });

  it("Given the purchase policy, Then complaints have a first-reply and a settlement deadline (Decree 248/2026, art. 7)", () => {
    expect(legalDoc("vi", "purchase").body).toContain("trong 2 ngày làm việc và giải quyết trong 7 ngày làm việc");
    expect(legalDoc("en", "purchase").body).toContain("within 2 working days and settles the complaint within 7 working days");
  });

  it("Given the purchase policy, Then it covers seller, price, payment, delivery, limits, refunds and complaints, and repeats the refund rule and limits of the terms", () => {
    const vi = legalDoc("vi", "purchase").body;
    const en = legalDoc("en", "purchase").body;
    for (const text of ["## Người bán", "## Giá", "## Cách mua", "## Nhận gói", "## Thời hạn và thiết bị", "## Ngừng dùng và hoàn tiền", "## Khiếu nại", "/pro/chinh-sach/"]) expect(vi).toContain(text);
    for (const text of ["## Seller", "## Prices", "## How to buy", "## Getting your plan", "## Length and devices", "## Stopping and refunds", "## Complaints", "/en/pro/policy/"]) expect(en).toContain(text);
    const terms = { vi: legalDoc("vi", "terms").body, en: legalDoc("en", "terms").body };
    for (const text of ["không cam kết hoàn tiền", "trong 7 ngày kể từ khi chuyển", "60 đáp án Pro", "200 lượt chạy code", "24 giờ", "khoảng một phút"]) {
      expect(vi).toContain(text);
      expect(terms.vi).toContain(text);
    }
    for (const text of ["does not promise refunds", "within 7 days", "60 different Pro answers", "200 code runs", "24 hours", "within a minute"]) {
      expect(en).toContain(text);
      expect(terms.en).toContain(text);
    }
    // Mọi thứ đang bán đều có tên trong chính sách.
    for (const item of ["Pro Max", "combo", "sổ tay", "khoá học"]) expect(vi).toContain(item);
    for (const item of ["Pro Max", "combo", "notebooks", "courses"]) expect(en).toContain(item);
    // Giá đổi trong admin, nên trang này chỉ trỏ sang bảng giá.
    expect(vi).not.toMatch(/\d{2,3}\.000đ/);
  });

  it("Given the rule against swearing at Otto, Then the terms state the warning, the lock, the loss of plans and how to appeal, and every refund text agrees", () => {
    const vi = legalDoc("vi", "terms").body;
    const en = legalDoc("en", "terms").body;
    for (const text of ["Không chửi thề với Otto", "Lần đầu, bạn nhận cảnh cáo", "tự khoá tài khoản", "mọi gói, sổ tay và khoá học đang có, không hoàn tiền", "để được xem lại"]) expect(vi).toContain(text);
    for (const text of ["No swearing at Otto", "The first time, you get a warning", "locks the account", "every plan, notebook and course you have, with no refund", "to have it reviewed"]) expect(en).toContain(text);
    expect(legalDoc("vi", "purchase").body).toContain("chửi thề với Otto sau khi đã được cảnh cáo");
    expect(legalDoc("en", "purchase").body).toContain("swearing at Otto after a warning");
    expect(legalDoc("vi", "privacy").body).toContain("Tin nhắn chửi thề");
    expect(legalDoc("en", "privacy").body).toContain("A message with swearing");
  });

  it("Given an English page, Then its internal links stay under /en", () => {
    for (const kind of ["terms", "privacy", "purchase"] as const) {
      const links = [...legalDoc("en", kind).body.matchAll(/\]\((\/[^)]*)\)/g)].map((match) => match[1]);
      expect(links.length).toBeGreaterThan(0);
      for (const link of links) expect(link.startsWith("/en/")).toBe(true);
    }
    expect(legalLabels("vi").consent.join("")).toContain("Khi tạo tài khoản, bạn đồng ý với");
  });
});

describe("community sections", () => {
  it("Given the privacy page, Then it covers comments, reports, opt-in public profiles and the opt-out leaderboard with names in both languages", () => {
    const vi = legalDoc("vi", "privacy").body;
    const en = legalDoc("en", "privacy").body;
    for (const text of ["## Bình luận", "Báo cáo", "mặc định riêng tư", "/leaderboard/", "/u/<tên>", "Ảnh đại diện và tên rút gọn", "\"Duy N.\"", "Ẩn tôi khỏi bảng xếp hạng"]) expect(vi).toContain(text);
    for (const text of ["## Comments", "Report", "private by default", "/en/leaderboard/", "/u/<name>", "profile pictures and short names", "\"Duy N.\"", "Hide me from the leaderboard"]) expect(en).toContain(text);
    // The board shows the short name unless the profile is public (LeaderboardService#row): no promise of full names.
    expect(vi).not.toContain("Tên và ảnh đại diện của thành viên");
    expect(en).not.toContain("The names and profile pictures of active members");
    expect(vi).not.toContain("Chỉ hồ sơ công khai mới có mặt");
    expect(en).not.toContain("Only public profiles appear");
  });

  it("Given both languages, Then privacy says question reads of signed-in members are recorded and kept 90 days", () => {
    const vi = legalDoc("vi", "privacy").body;
    const en = legalDoc("en", "privacy").body;
    for (const text of ["**Câu hỏi đã đọc.**", "khoảng 10 giây", "không tính vào giới hạn câu Pro", "- Câu hỏi đã đọc khi đăng nhập: 90 ngày."]) expect(vi).toContain(text);
    for (const text of ["**Questions read.**", "about 10 seconds", "never counts toward the daily Pro limit", "- Questions read while signed in: 90 days."]) expect(en).toContain(text);
  });

  it("Given the terms, Then they carry community rules saying the owner may remove content", () => {
    expect(legalDoc("vi", "terms").body).toContain("## Quy tắc cộng đồng");
    expect(legalDoc("vi", "terms").body).toContain("Người vận hành có thể gỡ bất kỳ nội dung nào");
    expect(legalDoc("en", "terms").body).toContain("## Community rules");
    expect(legalDoc("en", "terms").body).toContain("The operator may remove any content");
  });
});

describe("Pro sections", () => {
  it("Given both languages, Then privacy covers requests, orders, the view log with its 90-day retention, and the watermark", () => {
    const vi = legalDoc("vi", "privacy").body;
    const en = legalDoc("en", "privacy").body;
    for (const text of ["## Pro", "Xin dùng thử Pro", "(bắt buộc)", "cf-ipcountry", "90 ngày", "60 câu Pro khác nhau", "tối đa 5 năm", "VietQR"]) expect(vi).toContain(text);
    for (const body of [vi, en]) expect(body).not.toMatch(/junior|mid\b|senior/i);
    for (const text of ["## Pro", "Asking for a Pro trial", "(required)", "cf-ipcountry", "90 days", "60 different Pro questions", "at most 5 years", "VietQR"]) expect(en).toContain(text);
  });

  it("Given both languages, Then the terms state the 24-hour order expiry, no auto-renewal and the 7-day refund contact", () => {
    const vi = legalDoc("vi", "terms").body;
    const en = legalDoc("en", "terms").body;
    for (const text of ["24 giờ", "7 ngày", "xem xét riêng", "không trừ tiền định kỳ", "NGUYEN QUANG VINH", `mailto:${CONTACT_EMAIL}`]) expect(vi).toContain(text);
    for (const text of ["24 hours", "7 days", "handled individually", "no recurring charge", "NGUYEN QUANG VINH", `mailto:${CONTACT_EMAIL}`]) expect(en).toContain(text);
    // Không hứa hoàn tiền vô điều kiện, không hứa thời gian trả lời.
    for (const body of [vi, en]) expect(body).not.toMatch(/24h|48h|48 giờ|48 hours|không cần lý do|no questions asked/);
    // Không cam kết hoàn tiền (chủ dự án 12/12/2026), và trỏ sang trang Chính sách gói.
    expect(vi).toContain("không cam kết hoàn tiền");
    expect(en).toContain("does not promise refunds");
    expect(vi).toContain("](/pro/chinh-sach/)");
    expect(en).toContain("](/en/pro/policy/)");
  });

  it("Given prices change by the clock (01/01/2027), Then the terms write none by hand and point to the pages that read them", () => {
    const vi = legalDoc("vi", "terms").body;
    const en = legalDoc("en", "terms").body;
    for (const body of [vi, en]) expect(body).not.toMatch(/\d[.,]000 ?(đ|VND)/);
    expect(vi).toContain("[Gói](/pro/)");
    expect(en).toContain("[Plans](/en/pro/)");
    expect(vi).toContain("giữ nguyên giá lúc tạo tới khi hết hạn");
    expect(en).toContain("keeps the price it was created with until it expires");
  });
});
