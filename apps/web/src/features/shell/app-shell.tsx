"use client";

import { ArrowLeft, ChevronDown, Ellipsis, LockKeyhole, LogIn, Menu, PanelLeft } from "lucide-react";
import { isGated } from "@/features/access/gate";
import { MemberLink } from "@/features/access/member-link";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { CurrentUserProvider, useCurrentUser } from "@/features/auth/current-user";
import { BrandBadge } from "@/features/brand/logo";
import { LEGAL_PATHS, legalLabels } from "@/features/legal/content";
import { useProgressSync } from "@/features/progress/use-progress";
import { cn } from "@/lib/utils";
import { localePath, type Locale, type Strings } from "@/lib/i18n";
import { LanguageSwitch } from "./language-switch";
import { activeKey, navGroups, stripLocale, type MenuLabels, type NavGroup, type NavItem } from "./nav";
import { SearchCommand, type SearchItem } from "./search-command";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu, type UserMenuLabels } from "./user-menu";

export type ShellLabels = { siteTitle: string; nav: Strings["nav"]; menu: MenuLabels; user: UserMenuLabels };

type Props = { locale: Locale; labels: ShellLabels; searchItems: SearchItem[]; searchMoreUrl?: string; children: ReactNode };

const SIDEBAR_KEY = "sidebar";

function subscribeSidebarAttribute(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-sidebar"] });
  return () => observer.disconnect();
}
const COPYRIGHT: Record<Locale, string> = {
  vi: "© 2026 Nguyễn Quang Vinh. Nội dung thuộc bản quyền tác giả; khi trích dẫn, xin ghi nguồn kèm liên kết.",
  en: "© 2026 Nguyen Quang Vinh. All rights reserved; when quoting, please credit and link to the source.",
};
const STANDALONE_PREFIXES = ["/login", "/signup", "/invite", "/forgot-password", "/reset-password"];

// Khung app "bản vẽ kỹ thuật": sidebar cùng nền với trang, ngăn bằng một đường kẻ tóc (thu gọn được từ lg),
// bảy mục chính rồi nhóm Của tôi và Quản trị; thanh trên trong vùng nội dung; điện thoại: menu trượt từ trái + thanh dưới 4 mục và "Thêm".
export function AppShell(props: Props) {
  return (
    <CurrentUserProvider>
      <Shell {...props} />
    </CurrentUserProvider>
  );
}

function Shell({ locale, labels, searchItems, searchMoreUrl, children }: Props) {
  // Đồng bộ tiến độ với tài khoản ở mọi trang, không chỉ ở màn Phỏng vấn.
  useProgressSync();
  const pathname = stripLocale(usePathname());
  const groups = navGroups(locale, labels.menu);
  const current = activeKey(groups, pathname);
  const [isDrawerOpen, setDrawerOpen] = useState(false);

  // Màn xác thực đứng riêng, không sidebar: người dùng chưa vào app, chỉ cần đường về trang chủ.
  if (STANDALONE_PREFIXES.some((prefix) => pathname.startsWith(prefix))) {
    return (
      <div className="min-h-dvh">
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
        <nav className="flex-1 overflow-y-auto px-3 py-3">
          <SidebarGroups groups={groups} current={current} labels={labels} />
        </nav>
        <AboutLink locale={locale} label={labels.menu.about} isActive={pathname.startsWith("/about")} />
      </aside>

      <Sheet open={isDrawerOpen} onOpenChange={setDrawerOpen}>
        <SheetContent side="left" className="w-72 gap-0 bg-background p-0 [&>button]:sr-only">
          <SheetTitle className="sr-only">{labels.nav.mobile}</SheetTitle>
          <div className="flex h-14 shrink-0 items-center gap-2.5 border-b border-border px-4 text-ui font-bold tracking-tight">
            <BrandBadge />
            <span className="truncate">{labels.siteTitle}</span>
          </div>
          <nav className="overflow-y-auto px-3 py-3" onClick={(event) => (event.target as HTMLElement).closest("a") && setDrawerOpen(false)}>
            <SidebarGroups groups={groups} current={current} labels={labels} />
          </nav>
          <div className="mt-auto" onClick={() => setDrawerOpen(false)}>
            <AboutLink locale={locale} label={labels.menu.about} isActive={pathname.startsWith("/about")} />
          </div>
        </SheetContent>
      </Sheet>

      <div className="shell-content flex min-h-dvh flex-col transition-[padding] duration-200">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/90 px-4 backdrop-blur sm:px-6">
          <Button variant="ghost" size="icon" className="-ml-2 lg:hidden" aria-label={labels.nav.menu} onClick={() => setDrawerOpen(true)}>
            <Menu />
          </Button>
          <Link href={locale === "vi" ? "/" : "/en/"} className="flex items-center gap-2 font-bold lg:hidden" aria-label={labels.siteTitle}>
            <BrandBadge size="sm" />
            <span className="truncate max-sm:hidden">{labels.siteTitle}</span>
          </Link>
          <SearchCommand items={searchItems} moreUrl={searchMoreUrl} placeholder={labels.nav.searchHint} label={labels.nav.search} />
          <div className="ml-auto flex items-center gap-1">
            <LanguageSwitch locale={locale} label={labels.nav.language} />
            <ThemeToggle label={labels.nav.theme} />
            <UserMenu labels={labels.user} />
          </div>
        </header>
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="flex flex-wrap items-baseline gap-x-6 gap-y-2 border-t border-border px-4 py-5 pb-24 text-meta text-muted-foreground sm:px-8 lg:pb-5">
          <p className="min-w-0 flex-1 basis-80">{COPYRIGHT[locale]}</p>
          <nav aria-label={legalLabels(locale).nav} className="flex gap-4">
            <Link href={localePath(locale, LEGAL_PATHS.terms)} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">
              {legalLabels(locale).terms}
            </Link>
            <Link href={localePath(locale, LEGAL_PATHS.privacy)} className="inline-flex min-h-6 items-center underline-offset-4 hover:text-foreground hover:underline">
              {legalLabels(locale).privacy}
            </Link>
          </nav>
        </footer>
      </div>

      <BottomBar groups={groups} current={current} moreLabel={labels.menu.more} label={labels.nav.mobile} onMore={() => setDrawerOpen(true)} />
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

function SidebarGroups({ groups, current, labels }: { groups: NavGroup[]; current?: string; labels: ShellLabels }) {
  const { user, isLoading } = useCurrentUser();
  const isGuest = !user && !isLoading;
  const visible = (item: NavItem) => !item.anyPermission || item.anyPermission.some((permission) => user?.permissions.includes(permission));
  return (
    <div className="flex flex-col">
      {groups.map((group) => {
        const items = group.items.filter(visible);
        if (!items.length) return null;
        const links = items.map((item) => <SidebarLink key={item.key} item={item} isActive={item.key === current} isLocked={isGuest && isGated(item.match[0] ?? "")} />);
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

function SidebarLink({ item, isActive, isLocked }: { item: NavItem; isActive: boolean; isLocked: boolean }) {
  const Icon = item.icon;
  return (
    <MemberLink
      href={item.href}
      title={item.label}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "flex h-9 items-center gap-3 px-3 text-nav transition-colors",
        isActive ? "bg-primary-light font-medium text-sidebar-accent-foreground" : "text-nav-foreground hover:bg-item-hover hover:text-foreground [&>svg]:text-muted-foreground",
      )}
    >
      <Icon className="size-[17px] shrink-0" />
      <span className="shell-text flex-1 truncate">{item.label}</span>
      {isLocked && <LockKeyhole className="shell-text size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />}
    </MemberLink>
  );
}

// Chân sidebar: lối vào trang tác giả, có ảnh đại diện cho người đọc biết ai viết.
function AboutLink({ locale, label, isActive }: { locale: Locale; label: string; isActive: boolean }) {
  return (
    <div className="shrink-0 border-t border-border p-3">
      <Link
        href={locale === "vi" ? "/about/" : "/en/about/"}
        aria-current={isActive ? "page" : undefined}
        title={label}
        className={cn("flex h-10 items-center gap-3 px-2 text-nav transition-colors", isActive ? "bg-primary-light font-medium text-sidebar-accent-foreground" : "text-nav-foreground hover:bg-item-hover hover:text-foreground")}
      >
        <Image src="/about/avatar.webp" alt="" width={28} height={28} className="size-7 shrink-0 rounded-full object-cover" />
        <span className="shell-text truncate">{label}</span>
      </Link>
    </div>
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
  const cell = "flex flex-col items-center justify-center gap-0.5 text-meta font-medium";
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden" aria-label={label}>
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
      <button type="button" onClick={onMore} className={cn(cell, "cursor-pointer", isMoreActive ? "font-semibold text-primary" : "text-foreground")}>
        <Ellipsis className="size-5" />
        {moreLabel}
      </button>
    </nav>
  );
}
