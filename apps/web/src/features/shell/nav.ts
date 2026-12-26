import {
  Bookmark,
  Circle,
  BookMarked,
  CalendarCheck,
  Code2,
  Crown,
  FileText,
  FolderGit2,
  Gauge,
  Gift,
  GraduationCap,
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
  PawPrint,
  ReceiptText,
  Settings,
  SquareKanban,
  Sun,
  TrendingUp,
  Trophy,
  Users,
  UsersRound,
  Wallet,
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
  // Trang nằm bên trong mục này nhưng không phải của riêng nó: quản trị bật lại mục riêng (vd. Sổ tay) thì mục đó thắng.
  covers?: string[];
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
export type FeatureKey = "reviewPr" | "levelTest" | "incidentLabs" | "notebook" | "course" | "proMax" | "petGarden";
export type MenuBadge = "NEW" | "BETA";

export const BADGE_LABELS: Record<Locale, Record<MenuBadge, string>> = { vi: { NEW: "Mới", BETA: "Beta" }, en: { NEW: "New", BETA: "Beta" } };
export type NavGroup = { key: "main" | "mine" | "admin"; label?: string; items: NavItem[] };

// Icon từng mục quản trị: cùng bộ lucide, nét 17px như các mục khác.
const ADMIN_ICONS: Record<AdminArea, LucideIcon> = {
  overview: LayoutDashboard,
  people: Users,
  orders: ReceiptText,
  courses: GraduationCap,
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

// Menu cho khách và thành viên: sáu mục để học và Mentor 1:1 ở cuối (/mentor/, 23/12/2026). Sáu mục (22/12/2026: 203 thành viên mà chỉ 70 người từng mở một câu hỏi, vì lạc chứ không vì
// thiếu tính năng). Mọi trang khác giữ nguyên URL và nằm bên trong sáu mục: trắc nghiệm, phỏng vấn thử, AI chấm, đấu 1v1 trong
// Phỏng vấn (cùng Dán JD); sổ tay, từ vựng, đọc theo chương trong Bài viết; Java, SQL, mô phỏng, MiniWallet, AWS, Review PR, sự cố trong Luyện tập.
// Kho tài nguyên và Đóng góp ở chân trang; mời bạn, bảng xếp hạng ở menu tài khoản. Ô tìm vẫn ra mọi trang (server/destinations.ts).
// Của tôi chỉ hiện với thành viên. Khoá "exercises" giữ tên cũ để khớp bảng menu_item (V88 đổi nhãn và đường dẫn).
export function navGroups(locale: Locale, menu: MenuLabels): NavGroup[] {
  const href = (path: string) => localePath(locale, path);
  return [
    {
      key: "main",
      items: [
        { key: "roadmap", label: menu.roadmap, href: href("/roadmap/"), icon: MapIcon, match: ["/roadmap"], inBottomBar: true },
        { key: "interview", label: menu.interview, href: href("/interview/"), icon: MessagesSquare, match: ["/interview", "/review"], covers: ["/jd"], inBottomBar: true },
        { key: "posts", label: menu.posts, href: href("/posts/"), icon: LibraryBig, match: ["/posts", "/tags"], covers: ["/book", "/notebooks", "/vocab"], inBottomBar: true },
        { key: "exercises", label: menu.practice, href: href("/practice/"), icon: Code2, match: ["/practice"], covers: ["/project", "/architecture", "/review-pr", "/incident-labs", "/aws-labs", "/thu-thach", "/challenge"], inBottomBar: true },
        // Đã mở cho mọi người, nên menu dự phòng luôn có (chờ cờ thì mục này chen vào sau và đẩy Gói Pro xuống). API vẫn lọc
        // theo cờ level_test. Trang khoe kết quả /level-test/r/ và bảng xếp hạng cũng sáng mục này.
        { key: "level-test", label: menu.levelTest, href: href("/level-test/"), icon: Gauge, match: ["/level-test"] },
        { key: "pro", label: menu.pro, href: href("/pro/"), icon: Crown, match: ["/pro"], covers: ["/me/pro"] },
        { key: "mentor", label: menu.mentor, href: href("/mentor/"), icon: UsersRound, match: ["/mentor"] },
      ],
    },
    {
      key: "mine",
      label: menu.groups.mine,
      items: [
        { key: "progress", label: menu.progress, href: href("/me/"), icon: TrendingUp, match: ["/me"], exact: true, requiresAuth: true },
        // Lộ trình ôn cấp tốc (11/12/2026): lịch ôn theo ngày tới buổi phỏng vấn, mảng yếu của bài Kiểm tra trình độ trước.
        { key: "plan", label: menu.plan, href: href("/me/plan/"), icon: CalendarCheck, match: ["/me/plan"], requiresAuth: true },
        // Vườn linh thú (features/pet): cạnh lịch ôn vì cây trong vườn là các câu đang ôn. Chưa ra mắt thì chỉ hiện với người có cờ.
        { key: "garden", label: menu.garden, href: href("/me/garden/"), icon: PawPrint, match: ["/me/garden"], requiresAuth: true, feature: "petGarden" },
        { key: "saved", label: menu.saved, href: href("/me/saved/"), icon: Bookmark, match: ["/me/saved"], requiresAuth: true },
        { key: "boards", label: menu.boards, href: href("/me/boards/"), icon: SquareKanban, match: ["/me/boards"], requiresAuth: true },
        { key: "projects", label: menu.projects, href: href("/me/projects/"), icon: FolderGit2, match: ["/me/projects", "/projects"], requiresAuth: true },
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
  crown: Crown,
  "users-round": UsersRound,
  wallet: Wallet,
  "paw-print": PawPrint,
};

const FEATURE_KEYS: readonly string[] = ["reviewPr", "levelTest", "incidentLabs", "notebook", "course", "proMax", "petGarden"] satisfies FeatureKey[];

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
// "/project" (Luyện tập) không khớp "/projects/try/" (bản thử Hồ sơ dự án).
export function activeKey(groups: NavGroup[], pathname: string): string | undefined {
  const candidates = groups
    .flatMap((group) => group.items)
    .flatMap((item) => [
      ...item.match.map((prefix) => ({ key: item.key, prefix, exact: item.exact || prefix === "/", isOwn: true })),
      ...(item.covers ?? []).map((prefix) => ({ key: item.key, prefix, exact: false, isOwn: false })),
    ])
    .filter(({ prefix, exact }) => (exact ? pathname === prefix || pathname === `${prefix}/` : pathname === prefix || pathname.startsWith(prefix.endsWith("/") ? prefix : `${prefix}/`)));
  return candidates.sort((a, b) => b.prefix.length - a.prefix.length || Number(b.isOwn) - Number(a.isOwn))[0]?.key;
}

export { stripLocale } from "./strip-locale";
