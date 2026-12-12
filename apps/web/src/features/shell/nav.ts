import {
  Bookmark,
  Circle,
  BookMarked,
  CalendarCheck,
  Code2,
  FileText,
  FolderGit2,
  Gauge,
  Gift,
  Siren,
  HandHeart,
  KeyRound,
  Languages,
  LayoutDashboard,
  LibraryBig,
  Mail,
  Map as MapIcon,
  MessagesSquare,
  Network,
  NotebookPen,
  ReceiptText,
  Settings,
  SquareKanban,
  Sun,
  TrendingUp,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import { includes, type Audience, type Viewer } from "@/features/access/audience";
import { areaStrings } from "@/features/admin/area-strings";
import { ADMIN_AREAS, areaBadges, areaPath, areaPermissions, type AdminArea, type BadgeKey } from "@/features/admin/sections";
import { localePath, type Locale, type Strings } from "@/lib/i18n";

export type MenuLabels = Strings["web"]["menu"];

export type NavItem = {
  key: string;
  // Mục lấy từ /api/menu: API đã lọc theo cờ cho đúng người xem (khách cũng thấy tính năng đã ra mắt), web không lọc lại.
  fromApi?: boolean;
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
  // Nhóm Quản trị: các loại việc đang chờ của trang, cộng lại thành ô số bên phải.
  badges?: BadgeKey[];
  // Tính năng chưa ra mắt: chỉ hiện khi /api/me bật cờ đó (features/review-pr/gate.ts), không vào sitemap.
  feature?: FeatureKey;
  // Nhãn nhỏ cạnh tên mục, đặt ở /admin/access (Menu).
  badge?: MenuBadge;
  // Ai thấy mục này (từ GET /api/menu). API đã lọc cho tài khoản thật; web chỉ dùng để thu hẹp khi "xem với vai trò".
  audience?: Audience;
};
export type FeatureKey = "reviewPr" | "levelTest" | "incidentLabs" | "notebook" | "proMax";
export type MenuBadge = "NEW" | "BETA";

export const BADGE_LABELS: Record<Locale, Record<MenuBadge, string>> = { vi: { NEW: "Mới", BETA: "Beta" }, en: { NEW: "New", BETA: "Beta" } };
export type NavGroup = { key: "main" | "mine" | "admin"; label?: string; items: NavItem[] };

// Icon từng mục quản trị: cùng bộ lucide, nét 17px như các mục khác.
const ADMIN_ICONS: Record<AdminArea, LucideIcon> = {
  overview: LayoutDashboard,
  people: Users,
  orders: ReceiptText,
  content: FileText,
  levelTest: Gauge,
  email: Mail,
  access: KeyRound,
  settings: Settings,
};

// Nhóm Quản trị = năm trang của khu quản trị (features/admin/sections.ts): Tổng quan, Người dùng, Đơn hàng, Nội dung, Cài đặt;
// mỗi trang ẩn khi không mở được trang con nào. Tab là trang con nên tiền tố URL của trang làm mục sáng; Tổng quan khớp mọi
// đường còn lại dưới /admin (cả /admin/activity, /admin/sources).
function adminItems(locale: Locale): NavItem[] {
  const text = areaStrings(locale);
  return ADMIN_AREAS.map((area) => ({
    key: area === "overview" ? "admin" : `admin-${area}`,
    label: text.areas[area].label,
    href: localePath(locale, areaPath(area)),
    icon: ADMIN_ICONS[area],
    match: [area === "overview" ? "/admin" : areaPath(area).replace(/\/$/, "")],
    anyPermission: areaPermissions(area),
    badges: areaBadges(area),
  }));
}

// viewer: chỉ truyền khi quản trị đang "xem với vai trò" (thu hẹp theo vai trò giả); bình thường API đã lọc theo audience.
export function canSee(item: NavItem, permissions: readonly string[] | undefined, features?: Partial<Record<FeatureKey, boolean>>, viewer?: Viewer) {
  // 12/12/2026: khách không có /api/me nên trước đây mọi mục gắn cờ (Sổ tay, Kiểm tra trình độ) bị ẩn dù đã ra mắt.
  // Mục từ API thì tin API; chỉ lọc lại theo cờ khi quản trị "xem với vai trò" hoặc mục từ menu dự phòng.
  if (item.feature && (!item.fromApi || viewer) && features?.[item.feature] !== true) return false;
  if (viewer && item.audience && !includes(item.audience, viewer)) return false;
  return !item.anyPermission || item.anyPermission.some((permission) => permissions?.includes(permission));
}

// Menu tám mục theo việc người dùng đến làm (Lộ trình: trang riêng /roadmap/, lối vào chính của người mới, một mục menu là một trang, 06/12/2026; Kho tài nguyên thêm 05/12/2026; chủ dự án chốt 24/11/2026: "rối, không cô đọng"; Từ vựng thêm 26/11 theo yêu cầu
// chủ dự án, ngoại lệ của luật "không thêm mục menu cho một loại nội dung"), rồi hai nhóm phụ:
// Của tôi (tiến độ, đã lưu, bảng kanban riêng, hồ sơ dự án, mời bạn bè, đóng góp) và Quản trị (năm trang có tab, chỉ những trang người dùng có quyền). Sách tóm tắt nằm trong Bài viết ("Đọc theo chương"),
// Ôn thẻ thành chế độ Ôn lại trong Phỏng vấn.
export function navGroups(locale: Locale, menu: MenuLabels): NavGroup[] {
  const href = (path: string) => localePath(locale, path);
  return [
    {
      key: "main",
      items: [
        { key: "today", label: menu.today, href: href("/"), icon: Sun, match: ["/"], inBottomBar: true },
        { key: "roadmap", label: menu.roadmap, href: href("/roadmap/"), icon: MapIcon, match: ["/roadmap"], inBottomBar: true },
        { key: "posts", label: menu.posts, href: href("/posts/"), icon: LibraryBig, match: ["/posts", "/tags", "/book"], inBottomBar: true },
        { key: "interview", label: menu.interview, href: href("/interview/"), icon: MessagesSquare, match: ["/interview", "/review"], inBottomBar: true },
        // Sổ tay (09/12/2026): lý thuyết 5 phút trước khi luyện câu phỏng vấn. Chưa ra mắt: cờ notebook (/admin/access, features/notebook/gate.ts).
        { key: "notebook", label: menu.notebook, href: href("/notebooks/"), icon: NotebookPen, match: ["/notebooks"], feature: "notebook" },
        // Kiểm tra trình độ (09/12/2026): chưa ra mắt (feature levelTest, chỉ chủ site / quản trị) nên không vào sitemap; trang khoe
        // kết quả /level-test/r/ và bảng xếp hạng cũng sáng mục này.
        { key: "level-test", label: menu.levelTest, href: href("/level-test/"), icon: Gauge, match: ["/level-test"], feature: "levelTest" },
        { key: "simulations", label: menu.simulations, href: href("/architecture/"), icon: Network, match: ["/architecture"] },
        // Review PR (08/12/2026) và Sự cố production (11/12/2026) là tab của Bài tập (chỉ người qua cổng thấy), không có mục
        // riêng; trang một bài vẫn sáng Bài tập.
        { key: "exercises", label: menu.exercises, href: href("/project/"), icon: Code2, match: ["/project", "/practice", "/review-pr", "/incident-labs"] },
        { key: "resources", label: menu.resources, href: href("/resources/"), icon: BookMarked, match: ["/resources"] },
        { key: "vocab", label: menu.vocab, href: href("/vocab/"), icon: Languages, match: ["/vocab"] },
      ],
    },
    {
      key: "mine",
      label: menu.groups.mine,
      items: [
        { key: "progress", label: menu.progress, href: href("/me/"), icon: TrendingUp, match: ["/me"], exact: true, requiresAuth: true },
        // Lộ trình ôn cấp tốc (11/12/2026): lịch ôn theo ngày tới buổi phỏng vấn, mảng yếu của bài Kiểm tra trình độ trước.
        { key: "plan", label: menu.plan, href: href("/me/plan/"), icon: CalendarCheck, match: ["/me/plan"], requiresAuth: true },
        { key: "saved", label: menu.saved, href: href("/me/saved/"), icon: Bookmark, match: ["/me/saved"], requiresAuth: true },
        { key: "boards", label: menu.boards, href: href("/me/boards/"), icon: SquareKanban, match: ["/me/boards"], requiresAuth: true },
        { key: "projects", label: menu.projects, href: href("/me/projects/"), icon: FolderGit2, match: ["/me/projects", "/projects"], requiresAuth: true },
        { key: "invite", label: menu.invite, href: href("/me/invite/"), icon: Gift, match: ["/me/invite"], requiresAuth: true },
        { key: "contributions", label: menu.contributions, href: href("/me/contributions/"), icon: HandHeart, match: ["/me/contributions", "/contribute"], requiresAuth: true },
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

// Một mục của GET /api/menu (bảng menu_item, sửa ở /admin/access › Menu).
export type MenuApiItem = { key: string; group: "main" | "mine"; labelVi: string; labelEn: string; path: string; icon: string; badge?: MenuBadge | null; audience: Audience; flag?: string | null };

// Khoá icon trong bảng → icon lucide. Khoá lạ thì về chấm tròn, không vỡ menu.
export const MENU_ICONS: Record<string, LucideIcon> = {
  sun: Sun,
  map: MapIcon,
  "library-big": LibraryBig,
  "messages-square": MessagesSquare,
  gauge: Gauge,
  network: Network,
  code: Code2,
  "book-marked": BookMarked,
  languages: Languages,
  "trending-up": TrendingUp,
  bookmark: Bookmark,
  "square-kanban": SquareKanban,
  "folder-git": FolderGit2,
  gift: Gift,
  "hand-heart": HandHeart,
  trophy: Trophy,
  "calendar-check": CalendarCheck,
  "notebook-pen": NotebookPen,
  siren: Siren,
};

const FEATURE_KEYS: readonly string[] = ["reviewPr", "levelTest", "incidentLabs", "notebook", "proMax"] satisfies FeatureKey[];

// Sidebar dựng từ API: thứ tự, nhãn, ẩn hiện và nhãn nhỏ lấy từ bảng; cách một mục sáng lên (tiền tố đường dẫn, exact,
// thanh dưới điện thoại, cần đăng nhập) vẫn lấy từ menu tĩnh theo khoá. Nhóm Quản trị luôn từ code (quyền), để không mục
// nào ẩn được lối vào /admin/access. API lỗi hay chưa trả lời thì dùng navGroups (menu tĩnh) như trước.
export function groupsFromMenu(locale: Locale, menu: MenuLabels, items: readonly MenuApiItem[]): NavGroup[] {
  const fallback = navGroups(locale, menu);
  const known = new Map(fallback.flatMap((group) => group.items).map((item) => [item.key, item]));
  const build = (group: "main" | "mine"): NavItem[] =>
    items
      .filter((item) => item.group === group)
      .map((item) => {
        const base = known.get(item.key);
        return {
          ...base,
          key: item.key,
          label: locale === "vi" ? item.labelVi : item.labelEn,
          href: localePath(locale, item.path),
          icon: MENU_ICONS[item.icon] ?? base?.icon ?? Circle,
          match: base?.match ?? [item.path.replace(/\/$/, "") || "/"],
          badge: item.badge ?? undefined,
          audience: item.audience,
          feature: item.flag && FEATURE_KEYS.includes(item.flag) ? (item.flag as FeatureKey) : base?.feature,
          fromApi: true,
        };
      });
  return fallback.map((group) => (group.key === "admin" ? group : { ...group, items: build(group.key) }));
}

// pathname đã bỏ tiền tố /en. Mục cụ thể hơn thắng (Đã lưu thắng Tiến độ ở /me/saved). So theo từng đoạn path:
// "/project" (Bài tập) không khớp "/projects/try/" (bản thử Hồ sơ dự án).
export function activeKey(groups: NavGroup[], pathname: string): string | undefined {
  const candidates = groups
    .flatMap((group) => group.items)
    .flatMap((item) => item.match.map((prefix) => ({ key: item.key, prefix, exact: item.exact || prefix === "/" })))
    .filter(({ prefix, exact }) => (exact ? pathname === prefix || pathname === `${prefix}/` : pathname === prefix || pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`)));
  return candidates.sort((a, b) => b.prefix.length - a.prefix.length)[0]?.key;
}

export { stripLocale } from "./strip-locale";
