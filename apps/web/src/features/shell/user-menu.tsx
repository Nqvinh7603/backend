"use client";

import { Code2, Crown, Gift, LogOut, PawPrint, ReceiptText, TrendingUp, Trophy, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { Avatar, AvatarImage } from "@/components/ui/avatar";
import { MemberFallback } from "@/features/avatar/member-fallback";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { signOut, useCurrentUser, type CurrentUser } from "@/features/auth/current-user";
import { withNextHref } from "@/features/auth/post-auth";
import { plotOf } from "@/features/pet/garden";
import { GARDEN_PATH } from "@/features/pet/gate";
import { useProStatus } from "@/features/pro/use-pro-status";
import { getProgress, getServerProgress, streak, subscribeProgress } from "@/features/progress/store";
import { useNow, useProgress } from "@/features/progress/use-progress";
import { localePath, type Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { accountStatus, accountStatusText, type AccountStatus } from "./account-status";
import { visiblePath } from "./strip-locale";
import { ViewAsMenuItems } from "./view-as";

export type UserMenuLabels = { signIn: string; signUp: string; signUpShort: string; signOut: string; loginHref: string; signupHref: string };

const STRINGS = {
  vi: {
    account: "Tài khoản",
    progress: "Tiến độ",
    garden: "Vườn linh thú",
    ripe: (count: number) => `${count} cây chín`,
    leaderboard: "Bảng xếp hạng",
    pro: "Gói của tôi",
    orders: "Lịch sử mua hàng",
    upgrade: "Nâng cấp",
    invite: "Mời bạn bè",
    inviteBonus: "+7 ngày Pro",
    ide: "Plugin IntelliJ / VS Code",
    streak: (days: number) => `${days} ngày liên tiếp`,
  },
  en: {
    account: "Account",
    progress: "Progress",
    garden: "Pet garden",
    ripe: (count: number) => `${count} ripe`,
    leaderboard: "Leaderboard",
    pro: "My plan",
    orders: "Purchase history",
    upgrade: "Upgrade",
    invite: "Invite friends",
    inviteBonus: "+7 days Pro",
    ide: "IntelliJ / VS Code plugin",
    streak: (days: number) => `${days}-day streak`,
  },
} satisfies Record<Locale, unknown>;

// Mục cao 40px trên điện thoại (chạm được), 36px từ sm như sidebar; chữ dài thì xuống dòng chứ không tràn.
const ITEM = "min-h-10 gap-2.5 px-2.5 py-1.5 sm:min-h-9";

// Chưa đăng nhập: nút chính "Đăng ký miễn phí" (điện thoại: "Đăng ký", luôn có chữ) và link chữ "Đăng nhập" (từ sm).
// Đang hỏi /api/me: người lần trước là khách (hay mới vào) thấy ngay hai nút đó, đã có sẵn trong HTML; người lần trước là thành viên
// thấy ô xám cỡ avatar. CSS chọn theo html[data-banner-audience] đặt trước khi vẽ (globals.css), nên đầu trang không xô khi /api/me về.
// Đã đăng nhập: avatar và menu tài khoản, chỉ giữ thứ thuộc về người đó: việc học, gói và quà mời, vai trò xem thử (quản trị), đăng xuất.
// Trang chủ ("Việc hôm nay") bấm logo là tới, thông báo ở chuông bên cạnh: không lặp lại ở đây.
export function UserMenu({ locale, labels }: { locale: Locale; labels: UserMenuLabels }) {
  const { user, isLoading } = useCurrentUser();
  // Khách bấm Đăng ký / Đăng nhập ở một trang cụ thể (bài SQL từ Threads…): xong việc quay lại đúng trang đó.
  const from = visiblePath(locale, usePathname());
  // Lượt thử Pro chỉ cần cho thành viên, và chỉ hỏi /api/pro/status lần đầu mở menu: mở lại dùng kết quả đã có.
  const [hasOpened, setHasOpened] = useState(false);
  const isMember = Boolean(user && !user.bypass && user.tier !== "PRO");
  const { status: proStatus } = useProStatus(locale, isMember && hasOpened);
  if (!user) {
    return (
      <>
        {isLoading && <div className="hide-for-guests ml-1 size-9 shrink-0 animate-pulse rounded-full bg-muted motion-reduce:animate-none" aria-hidden="true" />}
        <div className={cn("ml-1 flex items-center gap-1", isLoading && "guest-only")}>
          <a href={withNextHref(labels.loginHref, from)} className="inline-flex h-9 items-center px-2.5 text-ui font-semibold text-foreground underline-offset-4 hover:underline max-sm:hidden">
            {labels.signIn}
          </a>
          <Button asChild size="sm" variant="cta" className="px-3 sm:px-3.5">
            <a href={withNextHref(labels.signupHref, from)}>
              <span className="sm:hidden">{labels.signUpShort}</span>
              <span className="max-sm:hidden">{labels.signUp}</span>
            </a>
          </Button>
        </div>
      </>
    );
  }
  const t = STRINGS[locale];
  const status = accountStatus(user, proStatus?.trial);
  return (
    <DropdownMenu onOpenChange={(open) => open && setHasOpened(true)}>
      <DropdownMenuTrigger
        aria-label={t.account}
        className="ml-1 cursor-pointer rounded-full outline-none transition-shadow focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background data-[state=open]:ring-2 data-[state=open]:ring-primary/40"
      >
        <UserAvatar user={user} className="size-9" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" collisionPadding={8} className="w-72 max-w-[calc(100vw-1rem)]">
        <AccountHeader user={user} status={status} locale={locale} />
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <MenuLink href={localePath(locale, "/me/")} icon={TrendingUp} trailing={<StreakMeta locale={locale} />}>
            {t.progress}
          </MenuLink>
          {user.features?.petGarden && (
            <MenuLink href={localePath(locale, GARDEN_PATH)} icon={PawPrint} trailing={<RipeMeta locale={locale} />}>
              {t.garden}
            </MenuLink>
          )}
          <MenuLink href={localePath(locale, "/leaderboard/")} icon={Trophy}>
            {t.leaderboard}
          </MenuLink>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <MenuLink href={localePath(locale, "/me/pro/")} icon={Crown} trailing={status.kind === "member" && <span className="text-xs font-semibold text-primary!">{t.upgrade}</span>}>
            {t.pro}
          </MenuLink>
          <MenuLink href={localePath(locale, "/me/orders/")} icon={ReceiptText}>
            {t.orders}
          </MenuLink>
          <MenuLink href={localePath(locale, "/me/invite/")} icon={Gift} trailing={<span className="text-xs text-muted-foreground">{t.inviteBonus}</span>}>
            {t.invite}
          </MenuLink>
          <MenuLink href={localePath(locale, "/me/ide/")} icon={Code2}>
            {t.ide}
          </MenuLink>
        </DropdownMenuGroup>
        <ViewAsMenuItems locale={locale} />
        <DropdownMenuSeparator />
        <DropdownMenuItem className={ITEM} onSelect={() => void signOut()}>
          <LogOut className="text-muted-foreground" />
          {labels.signOut}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function UserAvatar({ user, className }: { user: CurrentUser; className?: string }) {
  return (
    <Avatar className={className}>
      {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />}
      <MemberFallback id={user.id} name={user.name} email={user.email} />
    </Avatar>
  );
}

// Đầu menu: avatar, tên, email (cắt phần trước @, giữ tên miền), rồi nhãn hạng và một câu trạng thái.
function AccountHeader({ user, status, locale }: { user: CurrentUser; status: AccountStatus; locale: Locale }) {
  const { label, detail } = accountStatusText(status, locale);
  const at = user.email.lastIndexOf("@");
  return (
    <DropdownMenuLabel className="flex items-start gap-3 px-2.5 py-2.5 font-normal">
      <UserAvatar user={user} className="size-10" />
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        {user.name && (
          <span className="truncate text-sm font-semibold text-foreground" title={user.name}>
            {user.name}
          </span>
        )}
        <span className="flex min-w-0 text-xs text-muted-foreground" title={user.email}>
          <span className="min-w-0 truncate">{at > 0 ? user.email.slice(0, at) : user.email}</span>
          {at > 0 && <span className="max-w-full shrink-0 truncate">{user.email.slice(at)}</span>}
        </span>
        <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
          <span className="font-semibold text-foreground">{label}</span>
          {detail && <span>{detail}</span>}
        </span>
      </div>
    </DropdownMenuLabel>
  );
}

function MenuLink({ href, icon: Icon, trailing, children }: { href: string; icon: LucideIcon; trailing?: ReactNode; children: ReactNode }) {
  return (
    <DropdownMenuItem asChild className={ITEM}>
      <Link href={href} prefetch={false}>
        <Icon className="text-muted-foreground" />
        <span className="min-w-0 flex-1">{children}</span>
        {trailing}
      </Link>
    </DropdownMenuItem>
  );
}

// Số cây chín đang chờ hái, đúng số trên trang vườn. Không có cây chín thì không hiện.
function RipeMeta({ locale }: { locale: Locale }) {
  const { cards } = useProgress();
  const { ripe } = plotOf(cards, useNow(), 0);
  if (ripe < 1) return null;
  return <span className="text-xs text-muted-foreground tabular-nums">{STRINGS[locale].ripe(ripe)}</span>;
}

// Chuỗi ngày học đọc thẳng từ kho tiến độ trên máy (không gọi mạng, không bật đồng bộ). 0 ngày thì không hiện.
function StreakMeta({ locale }: { locale: Locale }) {
  const days = useSyncExternalStore(subscribeProgress, () => streak(getProgress()), () => streak(getServerProgress()));
  if (days < 1) return null;
  return <span className="text-xs text-muted-foreground tabular-nums">{STRINGS[locale].streak(days)}</span>;
}
