import type { CommunitySurface } from "@/lib/community";
import type { Locale } from "@/lib/i18n";

// Bấm link Discord: báo phễu community_clicked (detail = chỗ bấm). API chỉ nhận sự kiện của thành viên đã đăng nhập,
// nên khách không gửi gì (tránh một yêu cầu 401 vô ích). keepalive: link mở tab mới, nhưng người dùng có thể đóng trang ngay.
export function trackCommunityClick(surface: CommunitySurface, isSignedIn: boolean, report: (event: "community_clicked", detail: string, options: { keepalive?: boolean }) => void): boolean {
  if (!isSignedIn) return false;
  report("community_clicked", surface, { keepalive: true });
  return true;
}

export function communityStrings(locale: Locale) {
  return locale === "vi"
    ? {
        footer: "Discord",
        title: "Cộng đồng ôn phỏng vấn Java",
        body: "Hỏi đáp Java/Spring, SQL, system design, chia sẻ kinh nghiệm đi phỏng vấn — miễn phí.",
        join: "Vào Discord",
        newTab: "(mở tab mới)",
        proPerk: "Khu riêng trên Discord: hỏi đáp ưu tiên, nhờ review code",
        proRow: "Cộng đồng Discord",
        proCells: ["Khu chung", "Khu chung", "Khu chung + khu Pro riêng"] as const,
        proInvite: "Cộng đồng Discord mở cho mọi người.",
      }
    : {
        footer: "Discord",
        title: "Java interview community",
        body: "Q&A on Java/Spring, SQL and system design, plus real interview stories — free.",
        join: "Join Discord",
        newTab: "(opens in a new tab)",
        proPerk: "Private Discord area: priority Q&A, code reviews",
        proRow: "Discord community",
        proCells: ["Open server", "Open server", "Open server + private Pro area"] as const,
        proInvite: "The Discord community is open to everyone.",
      };
}
