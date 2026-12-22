"use client";

import { ArrowLeft, ChevronDown, Ellipsis, LockKeyhole, LogIn, Menu, MessagesSquare, PanelLeft, ShieldCheck } from "lucide-react";
import { isGated } from "@/features/access/gate";
import { MemberLink } from "@/features/access/member-link";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { SlideIndicator } from "@/components/ui/slide-indicator";
import { OnboardingCelebration, OnboardingChip } from "@/features/activation/onboarding-chip";
import { AdminSummaryProvider, useAdminSummary } from "@/features/admin/admin-summary";
import { areaStrings } from "@/features/admin/area-strings";
import { CurrentUserProvider, useCurrentUser, useFeatures } from "@/features/auth/current-user";
import { LeaderboardNotice } from "@/features/profile/leaderboard-notice";
import { ImpersonationBar } from "./impersonation";
import { ViewAsBar } from "./view-as";
import { BrandBadge } from "@/features/brand/logo";
import { communityStrings } from "@/features/community/community";
import { CompanionWidget } from "@/features/companion/companion-widget";
import { FooterFeedbackLinks } from "@/features/companion/footer-links";
import { CommunityLink } from "@/features/community/community-link";
import { QuestionTotalProvider } from "@/features/pro/site-counts";
import { PresenceHeartbeat } from "@/features/presence/presence-heartbeat";
import { LiveEvents } from "@/features/realtime/live-events";
import { LEGAL_PATHS, legalLabels } from "@/features/legal/content";
import { policyPath } from "@/features/pro/policy";
import { useProgressSync } from "@/features/progress/use-progress";
import { cn } from "@/lib/utils";
import { localePath, type Locale, type Strings } from "@/lib/i18n";
import { LanguageSwitch } from "./language-switch";
import { viewerOf } from "@/features/access/audience";
import { MenuProvider, useMenu } from "./menu-provider";
import { activeKey, BADGE_LABELS, canSee, groupsFromMenu, navGroups, stripLocale, type MenuApiItem, type MenuLabels, type NavGroup, type NavItem } from "./nav";
import { SearchCommand } from "./search-command";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu, type UserMenuLabels } from "./user-menu";

export type ShellLabels = { siteTitle: string; nav: Strings["nav"]; menu: MenuLabels; user: UserMenuLabels };

// banner: dải thông báo do quản trị đặt (server đọc bản cache), đứng trên cùng vùng nội dung, không dính.
// searchUrls: JSON tĩnh của bảng tìm, tải khi mở bảng lần đầu.
type Props = { locale: Locale; labels: ShellLabels; searchUrls: string[]; questionTotal?: number; menu?: MenuApiItem[] | null; banner?: ReactNode; children: ReactNode };

const SIDEBAR_KEY = "sidebar";

function subscribeSidebarAttribute(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sidebar"] });
  return () => observer.disconnect();
}
const COPYRIGHT: Record<Locale, string> = {
  vi: "© 2026 SteelReed. Khi trích dẫn nội dung, xin ghi nguồn SteelReed kèm liên kết.",
  en: "© 2026 SteelReed. When quoting, please credit SteelReed and link to the source.",
};
const FOOTER_NAV: Record<Locale, string> = { vi: "Liên kết chân trang", en: "Footer links" };
const POLICY_LABEL: Record<Locale, string> = { vi: "Chính sách gói", en: "Plan policy" };
const CONTRIBUTE_LABEL: Record<Locale, string> = { vi: "Đóng góp", en: "Contribute" };
const STANDALONE_PREFIXES = ["/login", "/signup", "/invite", "/forgot-password", "/reset-password"];

// Khung app "bản vẽ kỹ thuật": sidebar cùng nền với trang, ngăn bằng một đường kẻ tóc (thu gọn được từ lg),
// sáu mục chính rồi nhóm Của tôi và Quản trị (mọi mục của khu quản trị, kèm số việc đang chờ); thanh trên trong vùng nội dung; điện thoại: menu trượt từ trái + thanh dưới 4 mục và "Thêm".
export function AppShell(props: Props) {
  return (
    <CurrentUserProvider>
      <MenuProvider initialItems={props.menu}>
        {/* Nhịp "đang online": một lần cho cả app, chỉ khi đã đăng nhập và tab đang hiện. */}
        <PresenceHeartbeat />
        {/* Sự kiện trực tiếp (SSE): thanh toán xong, được mở Pro, đơn mới cho quản trị. */}
        <LiveEvents locale={props.locale} />
        <AdminSummaryProvider>
          <QuestionTotalProvider total={props.questionTotal}>
            <Shell {...props} />
          </QuestionTotalProvider>
        </AdminSummaryProvider>
      </MenuProvider>
    </CurrentUserProvider>
  );
}

function Shell({ locale, labels, searchUrls, banner, children }: Props) {
  // Đồng bộ tiến độ với tài khoản ở mọi trang, không chỉ ở màn Phỏng vấn.
  useProgressSync();
  const pathname = stripLocale(usePathname());
  // Menu từ API (thứ tự, ẩn hiện, nhãn đặt ở /admin/access); chưa có hay API lỗi thì menu tĩnh.
  const { items: menuItems } = useMenu();
  const groups = menuItems ? groupsFromMenu(locale, labels.menu, menuItems) : navGroups(locale, labels.menu);
  const current = activeKey(groups, pathname);
  const [isDrawerOpen, setDrawerOpen] = useState(false);
  const sidebarNav = useRef<HTMLElement>(null);

  // Nhóm Quản trị dài: mở thẳng /admin/settings/ trên màn thấp thì mục đang xem nằm dưới mép sidebar; cuộn vừa đủ để thấy nó.
  useEffect(() => {
    sidebarNav.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname]);

  // Màn xác thực đứng riêng, không sidebar: người dùng chưa vào app, chỉ cần đường về trang chủ.
  if (STANDALONE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return (
      <div className="min-h-dvh">
        <LeaderboardNotice locale={locale} />
        {banner}
        <header className="flex h-14 items-center gap-2 border-b border-border px-4 sm:px-6">
          <Link href={locale === "vi" ? "/" : "/en/"} className="flex h-10 items-center gap-1.5 px-2 text-ui font-semibold text-muted-foreground transition-colors hover:bg-item-hover hover:text-foreground">
            <ArrowLeft className="size-4" />
            {labels.siteTitle}
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitch locale={locale} label={labels.nav.language} />
            <ThemeToggle label={labels.nav.theme} />
          </div>
        </header>
        <main id="main">{children}</main>
      </div>
    );
  }

  return (
    <div className="min-h-dvh">
      <aside className="shell-sidebar fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-sidebar transition-[width] duration-200 lg:flex" aria-label={labels.nav.main}>
        <SidebarHeader locale={locale} labels={labels} />
        <nav ref={sidebarNav} className="relative flex-1 overflow-y-auto px-3 py-3">
          {/* Nền mục đang xem trượt sang mục mới khi đổi trang (thay cho nền tĩnh của từng mục sau khi JS chạy). */}
          <SlideIndicator axis="y" className="inset-x-3 w-auto bg-primary-light" />
          <OnboardingChip locale={locale} />
          <SidebarGroups locale={locale} groups={groups} current={current} labels={labels} />
        </nav>
      </aside>

      <Sheet open={isDrawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="w-72 gap-0 bg-background p-0 [&>button]:sr-only">
          <SheetTitle className="sr-only">{labels.nav.mobile}</SheetTitle>
          <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-4 text-ui font-bold tracking-tight">
            <BrandBadge />
            <span className="truncate">{labels.siteTitle}</span>
          </div>
          <nav className="min-h-0 flex-1 overflow-y-auto px-3 py-3" onClick={(event) => (event.target as HTMLElement).closest("a") && setDrawerOpen(false)}>
            <OnboardingChip locale={locale} />
            <SidebarGroups locale={locale} groups={groups} current={current} labels={labels} />
          </nav>
        </SheetContent>
      </Sheet>

      <div className="shell-content flex min-h-dvh flex-col transition-[padding] duration-200">
        {/* Dải "xem với vai trò" (chỉ quản trị, khi bật): nằm trên cùng trang, không dính, để không đè thanh dính của từng trang. */}
        {/* Dải "đang đăng nhập hộ" (chỉ khi chủ site dùng tài khoản thành viên): đỏ đậm, không tắt được. */}
        <ImpersonationBar locale={locale} />
        <ViewAsBar locale={locale} />
        {banner}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="-ml-2 lg:hidden" aria-label={labels.nav.menu} onClick={() => setDrawerOpen(true)}>
            <Menu />
          </Button>
          <Link href={locale === "vi" ? "/" : "/en/"} className="flex items-center gap-2 font-bold lg:hidden" aria-label={labels.siteTitle}>
            <BrandBadge size="sm" />
            <span className="truncate max-sm:hidden">{labels.siteTitle}</span>
          </Link>
          <SearchCommand locale={locale} urls={searchUrls} placeholder={labels.nav.searchHint} label={labels.nav.search} />
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitch locale={locale} label={labels.nav.language} />
            <ThemeToggle label={labels.nav.theme} />
            <UserMenu locale={locale} labels={labels.user} />
          </div>
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
        {/* pr-20 / lg:pr-24: chừa cột nút nổi của Otto ở góc phải dưới để không đè link cuối. */}
        <footer className="flex flex-wrap items-baseline gap-x-6 gap-y-2 border-t border-border py-5 pr-20 pb-24 pl-4 text-meta text-muted-foreground sm:pl-8 lg:pr-24 lg:pb-5">
          <p className="min-w-0 flex-1 basis-80">{COPYRIGHT[locale]}</p>
          <nav aria-label={FOOTER_NAV[locale]} className="flex flex-wrap gap-x-4 gap-y-1">
            <Link href={localePath(locale, "/about/")} aria-current={pathname.startsWith("/about") ? "page" : undefined} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">
              {labels.menu.about}
            </Link>
            <Link href={localePath(locale, "/resources/")} aria-current={pathname.startsWith("/resources") ? "page" : undefined} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">
              {labels.menu.resources}
            </Link>
            <Link href={localePath(locale, "/contribute/")} aria-current={pathname.startsWith("/contribute") ? "page" : undefined} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">
              {CONTRIBUTE_LABEL[locale]}
            </Link>
            <Link href={localePath(locale, "/pro/")} aria-current={pathname.startsWith("/pro") ? "page" : undefined} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">
              {labels.menu.pro}
            </Link>
            <Link href={policyPath(locale)} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">
              {POLICY_LABEL[locale]}
            </Link>
            <CommunityLink surface="footer" newTabLabel={communityStrings(locale).newTab} className="inline-flex min-h-6 items-center gap-1.5 underline-offset-4 hover:text-foreground hover:underline">
              <MessagesSquare className="size-3.5" aria-hidden="true" />
              {communityStrings(locale).footer}
            </CommunityLink>
            <FooterFeedbackLinks locale={locale} className="inline-flex min-h-6 cursor-pointer items-center gap-1.5 underline-offset-4 hover:text-foreground hover:underline" />
            <Link href={localePath(locale, LEGAL_PATHS.terms)} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">
              {legalLabels(locale).terms}
            </Link>
            <Link href={localePath(locale, LEGAL_PATHS.privacy)} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">
              {legalLabels(locale).privacy}
            </Link>
          </nav>
        </footer>
      </div>

      <OnboardingCelebration locale={locale} />
      <BottomBar groups={groups} current={current} moreLabel={labels.menu.more} label={labels.nav.mobile} onMore={() => setDrawerOpen(true)} />
      {/* Otto + nút báo lỗi góc phải dưới, và hộp "Góp ý & báo lỗi" (features/companion). */}
      <CompanionWidget locale={locale} pathname={pathname} />
    </div>
  );
}

function SidebarHeader({ locale, labels }: { locale: Locale; labels: ShellLabels }) {
  // Trạng thái thu gọn nằm trên <html data-sidebar> (script trong <head> gắn trước khi vẽ); theo dõi thuộc tính đó để nút có nhãn đúng.
  const isCollapsed = useSyncExternalStore(subscribeSidebarAttribute, () => document.documentElement.dataset.sidebar === "collapsed", () => false);

  function toggle() {
    const next = !isCollapsed;
    if (next) document.documentElement.dataset.sidebar = "collapsed";
    else delete document.documentElement.dataset.sidebar;
    try {
      localStorage.setItem(SIDEBAR_KEY, next ? "collapsed" : "open");
    } catch {
      // Trình duyệt chặn lưu trữ: lựa chọn chỉ sống trong trang này.
    }
  }

  return (
    <div className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-4">
      <Link href={locale === "vi" ? "/" : "/en/"} className="flex min-w-0 flex-1 items-center gap-2.5 font-bold" title={labels.siteTitle}>
        <BrandBadge />
        <span className="shell-text truncate text-ui font-bold tracking-tight">{labels.siteTitle}</span>
      </Link>
      <Button variant="ghost" size="icon" className="shell-toggle text-muted-foreground" aria-label={isCollapsed ? labels.nav.expand : labels.nav.collapse} aria-pressed={isCollapsed} onClick={toggle}>
        <PanelLeft />
      </Button>
    </div>
  );
}

function SidebarGroups({ locale, groups, current, labels }: { locale: Locale; groups: NavGroup[]; current?: string; labels: ShellLabels }) {
  const { user, isLoading, viewAs } = useCurrentUser();
  const features = useFeatures();
  const isGuest = !user && !isLoading;
  // "Xem với vai trò": API lọc menu theo tài khoản thật, nên thu hẹp thêm theo vai trò đang giả.
  const viewer = viewAs ? viewerOf(user, viewAs === "max") : undefined;
  const badgeLabels = BADGE_LABELS[locale];
  return (
    <div className="flex flex-col">
      {groups.map((group) => {
        const items = group.items.filter((item) => canSee(item, user?.permissions, features, viewer));
        if (!items.length) return null;
        if (group.key === "admin") return <AdminGroup key={group.key} locale={locale} group={group} items={items} current={current} label={labels.menu.admin} />;
        const links = items.map((item) => <SidebarLink key={item.key} item={item} isActive={item.key === current} isLocked={isGuest && isGated(item.match[0] ?? "")} badgeLabel={item.badge ? badgeLabels[item.badge] : undefined} />);
        if (!group.label) {
          return (
            <div key={group.key} className="flex flex-col gap-1">
              {links}
            </div>
          );
        }
        return (
          <CollapsibleGroup key={group.key} group={group} label={group.label} hasCurrent={items.some((item) => item.key === current)}>
            {group.key === "mine" && isGuest ? <SignInPrompt text={labels.menu.signInPrompt} action={labels.user.signIn} href={labels.user.loginHref} /> : links}
          </CollapsibleGroup>
        );
      })}
    </div>
  );
}

// Nhóm có nhãn nhỏ chữ thường (12/16 600 xám, thang SteelReed 26/11/2026), bấm để thu gọn; nhóm chứa trang đang xem luôn mở lúc tải trang.
function CollapsibleGroup({ group, label, hasCurrent, children }: { group: NavGroup; label: string; hasCurrent: boolean; children: ReactNode }) {
  const [isOpen, setOpen] = useState(true);
  const id = `nav-group-${group.key}`;
  return (
    <div className="mt-5">
      <button
        type="button"
        aria-expanded={isOpen || hasCurrent}
        aria-controls={id}
        onClick={() => setOpen(!isOpen)}
        className="shell-text flex h-8 w-full cursor-pointer items-center px-3 text-label text-muted-foreground transition-colors hover:text-foreground"
      >
        {label}
        <ChevronDown className={cn("ml-auto size-4 transition-transform duration-200 motion-reduce:transition-none", !(isOpen || hasCurrent) && "-rotate-90")} />
      </button>
      <div id={id} inert={!(isOpen || hasCurrent)} className={cn("grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none", isOpen || hasCurrent ? "grid-rows-[1fr]" : "grid-rows-[0fr]")}>
        <div className="flex min-h-0 flex-col gap-1 overflow-hidden pt-1">{children}</div>
      </div>
    </div>
  );
}

// Nhóm Quản trị: năm trang (Tổng quan, Người dùng, Đơn hàng, Nội dung, Cài đặt), mỗi mục kèm ô số việc đang chờ của
// cả trang (tổng các tab). Các tab nằm trong đầu trang, không thành menu thứ hai. Sidebar thu gọn chỉ còn một icon Quản trị
// dẫn về Tổng quan (chấm nhấn khi có việc chờ). Menu trượt trên điện thoại hiện đủ năm mục như sidebar mở.
function AdminGroup({ locale, group, items, current, label }: { locale: Locale; group: NavGroup; items: NavItem[]; current?: string; label: string }) {
  const { summary, reload } = useAdminSummary();
  const text = areaStrings(locale);
  const countOf = (item: NavItem) => (item.badges ?? []).reduce((sum, badge) => sum + (summary?.[badge] ?? 0), 0);
  // Tổng quan đã là tổng mọi việc đang chờ (các mục khác là phần của nó), nên lấy số lớn nhất, không cộng dồn.
  const total = items.reduce((max, item) => Math.max(max, countOf(item)), 0);
  const isInAdmin = items.some((item) => item.key === current);
  const rows = items.map((item) => {
    const count = countOf(item);
    return <SidebarLink key={item.key} item={item} isActive={item.key === current} isLocked={false} count={count} countLabel={count ? text.pending(count) : undefined} onNavigate={reload} />;
  });
  const overview = items[0];
  // Nhóm này chỉ biết có hay không sau /api/me. Nó luôn đứng cuối sidebar nên không đẩy mục nào; hiện dần thay vì bật ra.
  return (
    <div className="animate-in duration-300 fade-in motion-reduce:animate-none">
      <div className="shell-expanded-only">
        <CollapsibleGroup group={group} label={group.label ?? label} hasCurrent={isInAdmin}>
          {rows}
        </CollapsibleGroup>
      </div>
      <div className="shell-collapsed-only mt-5 pt-1">
        <SidebarLink item={{ ...overview, key: "admin-collapsed", label, icon: ShieldCheck }} isActive={isInAdmin} isLocked={false} dotLabel={total ? text.pending(total) : undefined} onNavigate={reload} />
      </div>
    </div>
  );
}

type SidebarLinkProps = { item: NavItem; isActive: boolean; isLocked: boolean; count?: number; countLabel?: string; dotLabel?: string; badgeLabel?: string; onNavigate?: () => void };

function SidebarLink({ item, isActive, isLocked, count = 0, countLabel, dotLabel, badgeLabel, onNavigate }: SidebarLinkProps) {
  const Icon = item.icon;
  return (
    <MemberLink
      href={item.href}
      title={item.label}
      // Thu gọn thì chữ của mục bị ẩn; tên đọc là title, kèm số việc chờ nếu có chấm.
      aria-label={dotLabel ? `${item.label} (${dotLabel})` : undefined}
      onClick={onNavigate}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "relative flex h-9 items-center gap-3 px-3 text-nav transition-colors",
        isActive ? "bg-primary-light font-medium text-sidebar-accent-foreground in-data-indicator:bg-transparent" : "text-nav-foreground hover:bg-item-hover hover:text-foreground [&>svg]:text-muted-foreground",
      )}
    >
      <Icon className="size-[17px] shrink-0" />
      <span className="shell-text flex-1 truncate">{item.label}</span>
      {/* Nhãn Mới / Beta (đặt ở /admin/access): chữ nhỏ trong khung kẻ tóc vuông, không pill, không màu nhấn. */}
      {badgeLabel && <span className="shell-text shrink-0 border border-border px-1 text-caption text-muted-foreground">{badgeLabel}</span>}
      {isLocked && <LockKeyhole className="shell-text size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
      {count > 0 && <PendingCount count={count} label={countLabel ?? ""} />}
      {dotLabel && <span className="absolute top-1.5 right-1.5 size-2 bg-primary" aria-hidden="true" />}
    </MemberLink>
  );
}

// Ô số vuông màu nhấn (không pill), tối đa "99+" để ô không giãn; trình đọc màn hình nghe "3 việc đang chờ".
function PendingCount({ count, label }: { count: number; label: string }) {
  return (
    <span className="shell-text inline-flex h-5 min-w-5 shrink-0 items-center justify-center bg-primary px-1.5 text-meta font-semibold text-primary-foreground tabular-nums">
      <span aria-hidden="true">{count > 99 ? "99+" : count}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

function SignInPrompt({ text, action, href }: { text: string; action: string; href: string }) {
  return (
    <div className="shell-text mx-1 border-t border-border pt-3">
      <p className="px-2 text-desc text-muted-foreground">{text}</p>
      <Button asChild size="sm" variant="outline" className="mt-3 w-full">
        <a href={href}>
          <LogIn />
          {action}
        </a>
      </Button>
    </div>
  );
}

function BottomBar({ groups, current, moreLabel, label, onMore }: { groups: NavGroup[]; current?: string; moreLabel: string; label: string; onMore: () => void }) {
  const items = groups.flatMap((group) => group.items).filter((item) => item.inBottomBar);
  const isMoreActive = Boolean(current) && !items.some((item) => item.key === current);
  const cell = "press flex flex-col items-center justify-center gap-0.5 text-meta font-medium";
  return (
    <nav className="shell-bottom-bar fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label={label}>
      {items.map((item) => {
        const Icon = item.icon;
        const isActive = item.key === current;
        return (
          <MemberLink key={item.key} href={item.href} aria-current={isActive ? "page" : undefined} className={cn(cell, isActive ? "font-semibold text-primary" : "text-foreground")}>
            <Icon className="size-5" />
            {item.short ?? item.label}
          </MemberLink>
        );
      })}
      <button type="button" onClick={onMore} data-active={isMoreActive || undefined} className={cn(cell, "cursor-pointer", isMoreActive ? "font-semibold text-primary" : "text-foreground")}>
        <Ellipsis className="size-5" />
        {moreLabel}
      </button>
      {/* Vạch nhấn trên mục đang xem, trượt sang mục mới. */}
      <SlideIndicator selector='[aria-current="page"], [data-active]' className="top-0 bottom-auto bg-primary" />
    </nav>
  );
}
