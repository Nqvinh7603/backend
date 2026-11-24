import { LinkTabs } from "@/components/link-tabs";
import { MemberLink } from "@/features/access/member-link";
import { getStrings, localePath, type Locale } from "@/lib/i18n";

// Hai cách xem cùng một bộ bài trong mục Bài viết: Thư viện (tìm, lọc) và Đọc theo chương (sách tóm tắt, /book/).
export function PostsTabs({ locale, active, isBookLocked }: { locale: Locale; active: "library" | "book"; isBookLocked?: boolean }) {
  const menu = getStrings(locale).web.menu;
  return (
    <LinkTabs
      className="mt-6"
      label={menu.posts}
      linkAs={MemberLink}
      tabs={[
        { href: localePath(locale, "/posts/"), label: menu.library, isActive: active === "library" },
        { href: localePath(locale, "/book/"), label: menu.book, isActive: active === "book", isLocked: isBookLocked },
      ]}
    />
  );
}
