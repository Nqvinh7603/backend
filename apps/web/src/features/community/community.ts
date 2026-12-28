import type { Locale } from "@/lib/i18n";

export function communityStrings(locale: Locale) {
  return locale === "vi"
    ? {
        footer: "Discord",
        title: "Cộng đồng học Java backend",
        body: "Hỏi khi học bị kẹt, từ Java, SQL tới Spring và system design. Có cả kinh nghiệm đi phỏng vấn. Miễn phí.",
        join: "Vào Discord",
        newTab: "(mở tab mới)",
        proInvite: "Cộng đồng Discord mở cho mọi người.",
        cta: "Cộng đồng Discord",
        dismiss: "Ẩn nút Discord trong 14 ngày",
      }
    : {
        footer: "Discord",
        title: "Java backend community",
        body: "Ask when you get stuck, from Java and SQL to Spring and system design. Interview stories too. Free.",
        join: "Join Discord",
        newTab: "(opens in a new tab)",
        proInvite: "The Discord community is open to everyone.",
        cta: "Discord community",
        dismiss: "Hide the Discord button for 14 days",
      };
}
