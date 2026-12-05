import {
  ChartNoAxesColumn,
  BadgeCheck,
  Bookmark,
  BookMarked,
  Code2,
  FileText,
  Inbox,
  KeyRound,
  Languages,
  LayoutDashboard,
  LibraryBig,
  Lightbulb,
  MailPlus,
  Map,
  MessageSquareText,
  MessagesSquare,
  Network,
  Newspaper,
  ReceiptText,
  ScrollText,
  Settings,
  SquareKanban,
  Sun,
  Tag,
  TrendingUp,
  TriangleAlert,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { areaStrings } from "@/features/admin/area-strings";
import { ADMIN_PERMISSIONS, ADMIN_SECTIONS, type AdminPageKey, type BadgeKey } from "@/features/admin/sections";
import { localePath, type Locale, type Strings } from "@/lib/i18n";

export type MenuLabels = Strings["web"]["menu"];

export type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: LucideIcon;
  // Tiền tố đường dẫn (đã bỏ /en) làm mục này sáng lên.
  match: string[];
  // Chỉ sáng khi đúng trang đó (Tiến độ ở /me/), không cho trang con chưa có mục riêng (/me/pro, /me/ide).
  exact?: boolean;
  // Thanh dưới trên điện thoại: tối đa 4 mục + "Thêm".
  inBottomBar?: boolean;
  // Nhãn ngắn cho thanh dưới khi nhãn đầy đủ quá dài.
  short?: string;
  requiresAuth?: boolean;
  // Chỉ hiện khi người dùng có ít nhất một quyền trong danh sách (khu quản trị).
  anyPermission?: string[];
  // Nhóm Quản trị: nhãn nhỏ của cụm mục (Người dùng, Pro & thanh toán…) và loại số việc đang chờ hiện bên phải.
  section?: string;
  badge?: BadgeKey;
};
export type NavGroup = { key: "main" | "mine" | "admin"; label?: string; items: NavItem[] };

// Icon từng mục quản trị: cùng bộ lucide, nét 17px như các mục khác.
const ADMIN_ICONS: Record<AdminPageKey, LucideIcon> = {
  overview: LayoutDashboard,
  users: Users,
  roles: KeyRound,
  invites: MailPlus,
  sources: ChartNoAxesColumn,
  proOrders: ReceiptText,
  proRequests: Inbox,
  proMembers: BadgeCheck,
  proPlans: Tag,
  content: FileText,
  comments: MessageSquareText,
  contributions: Lightbulb,
  newsletter: Newspaper,
  alerts: TriangleAlert,
  audit: ScrollText,
  settings: Settings,
};

// Nhóm Quản trị = các mục của khu quản trị (features/admin/sections.ts, cùng thứ tự), mỗi mục ẩn khi thiếu quyền.
// Tổng quan khớp mọi đường dưới /admin; mục cụ thể hơn thắng nhờ activeKey (tiền tố dài nhất).
function adminItems(locale: Locale): NavItem[] {
  const text = areaStrings(locale);
  const overview: NavItem = { key: "admin", label: text.pages.overview.label, href: localePath(locale, "/admin/"), icon: ADMIN_ICONS.overview, match: ["/admin"], anyPermission: ADMIN_PERMISSIONS };
  return [
    overview,
    ...ADMIN_SECTIONS.map((section) => ({
      key: `admin-${section.key}`,
      label: text.pages[section.key].label,
      href: localePath(locale, section.path),
      icon: ADMIN_ICONS[section.key],
      match: [section.path.replace(/\/$/, "")],
      anyPermission: [...section.permissions],
      section: text.groups[section.group] || undefined,
      badge: "badge" in section ? section.badge : undefined,
    })),
  ];
}

export function canSee(item: NavItem, permissions: readonly string[] | undefined) {
  return !item.anyPermission || item.anyPermission.some((permission) => permissions?.includes(permission));
}

// Menu tám mục theo việc người dùng đến làm (Kho tài nguyên thêm 05/12/2026; chủ dự án chốt 24/11/2026: "rối, không cô đọng"; Từ vựng thêm 26/11 theo yêu cầu
// chủ dự án, ngoại lệ của luật "không thêm mục menu cho một loại nội dung"), rồi hai nhóm phụ:
// Của tôi (tiến độ, đã lưu, bảng kanban riêng) và Quản trị (các mục của khu quản trị, chỉ những mục người dùng có quyền). Sách tóm tắt nằm trong Bài viết ("Đọc theo chương"),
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
        { key: "resources", label: menu.resources, href: href("/resources/"), icon: BookMarked, match: ["/resources"] },
        { key: "vocab", label: menu.vocab, href: href("/vocab/"), icon: Languages, match: ["/vocab"] },
      ],
    },
    {
      key: "mine",
      label: menu.groups.mine,
      items: [
        { key: "progress", label: menu.progress, href: href("/me/"), icon: TrendingUp, match: ["/me"], exact: true, requiresAuth: true },
        { key: "saved", label: menu.saved, href: href("/me/saved/"), icon: Bookmark, match: ["/me/saved"], requiresAuth: true },
        { key: "boards", label: menu.boards, href: href("/me/boards/"), icon: SquareKanban, match: ["/me/boards"], requiresAuth: true },
        { key: "leaderboard", label: menu.leaderboard, href: href("/leaderboard/"), icon: Trophy, match: ["/leaderboard", "/u"] },
      ],
    },
    {
      key: "admin",
      label: menu.groups.admin,
      items: adminItems(locale),
    },
  ];
}

// pathname đã bỏ tiền tố /en. Mục cụ thể hơn thắng (Đã lưu thắng Tiến độ ở /me/saved).
export function activeKey(groups: NavGroup[], pathname: string): string | undefined {
  const candidates = groups
    .flatMap((group) => group.items)
    .flatMap((item) => item.match.map((prefix) => ({ key: item.key, prefix, exact: item.exact || prefix === "/" })))
    .filter(({ prefix, exact }) => (exact ? pathname === prefix || pathname === `${prefix}/` : pathname.startsWith(prefix)));
  return candidates.sort((a, b) => b.prefix.length - a.prefix.length)[0]?.key;
}

export { stripLocale } from "./strip-locale";
