import { BookOpenText, Bookmark, ShieldCheck, Code2, Layers, LibraryBig, Map, MessagesSquare, Network, Sun, TrendingUp, type LucideIcon } from "lucide-react";
import { ADMIN_PERMISSIONS } from "@/features/admin/rbac";
import { localePath, type Locale, type Strings } from "@/lib/i18n";

export type MenuLabels = Strings["web"]["menu"];

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  // Tiền tố đường dẫn (đã bỏ /en) làm mục này sáng lên.
  match: string[];
  // Thanh dưới trên điện thoại: tối đa 4 mục + "Thêm".
  inBottomBar?: boolean;
  // Nhãn ngắn cho thanh dưới khi nhãn đầy đủ quá dài.
  short?: string;
  requiresAuth?: boolean;
  // Chỉ hiện khi người dùng có ít nhất một quyền trong danh sách (khu quản trị).
  anyPermission?: string[];
};
export type NavGroup = { key: "learn" | "practice" | "mine" | "start" | "admin"; label?: string; items: NavItem[] };

// Cây menu theo việc người dùng đến làm: học bài mới, luyện, xem tiến độ của mình.
// Ba cách duyệt cùng một bộ bài (lộ trình, thư viện, sách) nằm chung nhóm Học để người mới không phải đoán.
export function navGroups(locale: Locale, menu: MenuLabels): NavGroup[] {
  const href = (path: string) => localePath(locale, path);
  return [
    { key: "start", items: [{ key: "today", label: menu.today, href: href("/"), icon: Sun, match: ["/"], inBottomBar: true }] },
    {
      key: "learn",
      label: menu.groups.learn,
      items: [
        { key: "roadmap", label: menu.roadmap, href: href("/roadmap/"), icon: Map, match: ["/roadmap"], inBottomBar: true },
        { key: "library", label: menu.library, href: href("/posts/"), icon: LibraryBig, match: ["/posts", "/tags"], inBottomBar: true, short: menu.libraryShort },
        { key: "book", label: menu.book, href: href("/book/"), icon: BookOpenText, match: ["/book", "/cheatsheet"] },
      ],
    },
    {
      key: "practice",
      label: menu.groups.practice,
      items: [
        { key: "flashcards", label: menu.flashcards, href: href("/review/"), icon: Layers, match: ["/review"], inBottomBar: true },
        { key: "interview", label: menu.interview, href: href("/interview/"), icon: MessagesSquare, match: ["/interview"] },
        { key: "simulations", label: menu.simulations, href: href("/architecture/"), icon: Network, match: ["/architecture"] },
        { key: "project", label: menu.project, href: href("/project/"), icon: Code2, match: ["/project"] },
      ],
    },
    {
      key: "mine",
      label: menu.groups.mine,
      items: [
        { key: "progress", label: menu.progress, href: href("/me/"), icon: TrendingUp, match: ["/me"], requiresAuth: true },
        { key: "saved", label: menu.saved, href: href("/me/saved/"), icon: Bookmark, match: ["/me/saved"], requiresAuth: true },
        { key: "admin", label: menu.admin, href: href("/admin/"), icon: ShieldCheck, match: ["/admin"], anyPermission: ADMIN_PERMISSIONS },
      ],
    },
  ];
}


// pathname đã bỏ tiền tố /en. Mục cụ thể hơn thắng (Đã lưu thắng Tiến độ ở /me/saved).
export function activeKey(groups: NavGroup[], pathname: string): string | undefined {
  const candidates = groups
    .flatMap((group) => group.items)
    .flatMap((item) => item.match.map((prefix) => ({ key: item.key, prefix })))
    .filter(({ prefix }) => (prefix === "/" ? pathname === "/" : pathname.startsWith(prefix)));
  return candidates.sort((a, b) => b.prefix.length - a.prefix.length)[0]?.key;
}

export function stripLocale(pathname: string) {
  return pathname.replace(/^\/en(?=\/|$)/, "") || "/";
}
