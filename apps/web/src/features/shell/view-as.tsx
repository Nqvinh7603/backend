"use client";

import { Eye, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { VIEW_AS_ROLES, type ViewAs } from "@/features/access/view-as";
import { setViewAs, useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// "Xem với vai trò" (features/access/view-as.ts): mục trong menu tài khoản cho quản trị, và dải báo luôn hiện trên cùng khi
// đang bật (kể cả khi đang xem như khách, lúc menu tài khoản đã thành nút Đăng nhập), để không bao giờ quên mình đang giả vai trò.
const STRINGS = {
  vi: {
    menu: "Xem với vai trò",
    roles: { guest: "Khách", member: "Thành viên", pro: "Pro", max: "Pro Max" },
    active: (role: string) => `Đang xem như ${role}`,
    note: "Site hiển thị y như tài khoản đó. Không ghi lượt xem, không tính hạn mức.",
    exit: "Thoát",
  },
  en: {
    menu: "View as",
    roles: { guest: "Guest", member: "Member", pro: "Pro", max: "Pro Max" },
    active: (role: string) => `Viewing as ${role}`,
    note: "The site looks exactly like it does for that account. No views or limits are recorded.",
    exit: "Exit",
  },
} satisfies Record<Locale, unknown>;

// Bốn vai trò nằm trên một hàng (26/12/2026: bốn dòng riêng chiếm gần nửa menu và lẫn với các mục mở trang).

export function ViewAsMenuItems({ locale }: { locale: Locale }) {
  const { realUser, viewAs } = useCurrentUser();
  if (!realUser?.bypass) return null;
  const t = STRINGS[locale];
  return (
    <>
      <DropdownMenuSeparator />
      <DropdownMenuLabel className="px-2.5 text-xs font-normal text-muted-foreground">{t.menu}</DropdownMenuLabel>
      <DropdownMenuGroup aria-label={t.menu} className="mx-1.5 mb-1.5 flex gap-0.5 rounded-lg bg-muted p-0.5">
        {VIEW_AS_ROLES.map((role) => {
          const isActive = viewAs === role;
          return (
            <DropdownMenuItem
              key={role}
              onSelect={() => setViewAs(role)}
              aria-checked={isActive}
              role="menuitemradio"
              className={cn("min-h-9 flex-auto justify-center px-2 text-label whitespace-nowrap sm:min-h-8", isActive ? "bg-background font-semibold text-foreground" : "text-muted-foreground focus:bg-background")}
            >
              {t.roles[role]}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuGroup>
    </>
  );
}

export function ViewAsBar({ locale }: { locale: Locale }) {
  const { realUser, viewAs } = useCurrentUser();
  if (!realUser?.bypass || !viewAs) return null;
  const t = STRINGS[locale];
  return (
    <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-amber-500/40 bg-amber-100 px-4 py-2 text-ui text-amber-950 sm:px-6 dark:bg-amber-950 dark:text-amber-100">
      <Eye className="size-4 shrink-0" aria-hidden="true" />
      <p className="min-w-0 flex-1">
        <span className="font-semibold">{t.active(t.roles[viewAs])}</span>
        <span className="ml-3 max-sm:hidden">{t.note}</span>
      </p>
      <div className="flex items-center gap-1" role="group" aria-label={t.menu}>
        {VIEW_AS_ROLES.map((role: ViewAs) => (
          <Button key={role} size="sm" variant={role === viewAs ? "default" : "ghost"} aria-pressed={role === viewAs} onClick={() => role !== viewAs && setViewAs(role)}>
            {t.roles[role]}
          </Button>
        ))}
        <Button size="sm" variant="outline" onClick={() => setViewAs(null)}>
          <X />
          {t.exit}
        </Button>
      </div>
    </div>
  );
}
