import { LinkTabs } from "@/components/link-tabs";
import { MemberLink } from "@/features/access/member-link";
import { getStrings, localePath, type Locale } from "@/lib/i18n";

export type PostsTab = "library" | "book" | "notebooks" | "vocab";

// Các phần của Thư viện: Bài viết (tìm, lọc), Sổ tay, Khoá học, Từ vựng, Đọc theo chương (sách tóm tắt, chỉ thành viên thấy).
export function PostsTabs({ locale, active, className = "mt-6" }: { locale: Locale; active: PostsTab; className?: string }) {
  const menu = getStrings(locale).web.menu;
  return (
    <LinkTabs
      className={className}
      label={menu.library}
      linkAs={MemberLink}
      tabs={[
        { href: localePath(locale, "/posts/"), label: menu.posts, isActive: active === "library" },
        { href: localePath(locale, "/notebooks/"), label: menu.notebook, isActive: active === "notebooks" },
        { href: localePath(locale, "/courses/"), label: menu.courses, isActive: false },
        { href: localePath(locale, "/vocab/"), label: menu.vocab, isActive: active === "vocab" },
        { href: localePath(locale, "/book/"), label: menu.book, isActive: active === "book", className: "hide-for-guests" },
      ]}
    />
  );
}
