import { Bookmark, Code2, Languages, LibraryBig, Map, MessagesSquare, Network, ShieldCheck, Sun, TrendingUp, Trophy, type LucideIcon } from "lucide-react";
import { ADMIN_PERMISSIONS } from "@/features/admin/sections";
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
export type NavGroup = { key: "main" | "mine" | "admin"; label?: string; items: NavItem[] };

// Menu bảy mục theo việc người dùng đến làm (chủ dự án chốt 24/11/2026: "rối, không cô đọng"; Từ vựng thêm 26/11 theo yêu cầu
// chủ dự án, ngoại lệ của luật "không thêm mục menu cho một loại nội dung"), rồi hai nhóm phụ:
// Của tôi (tiến độ, đã lưu) và Quản trị (chỉ hiện với vai trò được phép). Sách tóm tắt nằm trong Bài viết ("Đọc theo chương"),
// Ôn thẻ thành chế độ Ôn lại trong Phỏng vấn.
export function navGroups(locale: Locale, menu: MenuLabels): NavGroup[] {
  const href = (path: string) => localePath(locale, path);
  return [
    {
      key: "main",
      items: [
        { key: "today", label: menu.today, href: href("/"), icon: Sun, match: ["/"], inBottomBar: true },
        { key: "roadmap", label: menu.roadmap, href: href("/roadmap/"), icon: Map, match: ["/roadmap"], inBottomBar: true },
        { key: "posts", label: menu.posts, href: href("/posts/"), icon: LibraryBig, match: ["/posts", "/tags", "/book"], inBottomBar: true },
        { key: "interview", label: menu.interview, href: href("/interview/"), icon: MessagesSquare, match: ["/interview", "/review"], inBottomBar: true },
        { key: "simulations", label: menu.simulations, href: href("/architecture/"), icon: Network, match: ["/architecture"] },
        { key: "exercises", label: menu.exercises, href: href("/project/"), icon: Code2, match: ["/project", "/practice"] },
        { key: "vocab", label: menu.vocab, href: href("/vocab/"), icon: Languages, match: ["/vocab"] },
      ],
    },
    {
      key: "mine",
      label: menu.groups.mine,
      items: [
        { key: "progress", label: menu.progress, href: href("/me/"), icon: TrendingUp, match: ["/me"], requiresAuth: true },
        { key: "saved", label: menu.saved, href: href("/me/saved/"), icon: Bookmark, match: ["/me/saved"], requiresAuth: true },
        { key: "leaderboard", label: menu.leaderboard, href: href("/leaderboard/"), icon: Trophy, match: ["/leaderboard", "/u"] },
      ],
    },
    {
      key: "admin",
      label: menu.groups.admin,
      items: [{ key: "admin", label: menu.admin, href: href("/admin/"), icon: ShieldCheck, match: ["/admin"], anyPermission: ADMIN_PERMISSIONS }],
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

export { stripLocale } from "./strip-locale";
