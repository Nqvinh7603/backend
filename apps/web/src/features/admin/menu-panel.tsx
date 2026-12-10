"use client";

import { ArrowDown, ArrowUp } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AUDIENCES, type Audience } from "@/features/access/audience";
import { api } from "@/features/api/client";
import { useMenu } from "@/features/shell/menu-provider";
import { BADGE_LABELS, MENU_ICONS, type MenuBadge } from "@/features/shell/nav";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { itemsOf, MENU_GROUPS, moved, settingsOf, type AdminMenuItem } from "./access-admin";
import { accessStrings, flagText } from "./access-strings";
import { SkeletonRows } from "./data-table";
import { LoadError } from "./list-states";
import { errorMessage, useResource } from "./use-resource";

const COLUMNS = 5;
const NO_BADGE = "none";
const BADGES: MenuBadge[] = ["NEW", "BETA"];

// Phân quyền › Menu: hai bảng (Nhóm chính, Của tôi), mỗi mục một dòng: lên / xuống, công tắc Hiện, Nhãn (Không, Mới,
// Beta) và Ai thấy. Mỗi thay đổi lưu ngay (PUT), rồi sidebar tải lại menu. Bảng ngắn và cố định (mục mới đến từ code),
// nên không phân trang: sắp thứ tự qua nhiều trang chỉ thêm rối. Ẩn mục chỉ là giao diện; trang vẫn có cổng riêng.
export function MenuPanel({ locale }: { locale: Locale }) {
  const text = accessStrings(locale);
  const t = text.menu;
  const list = useResource<AdminMenuItem[]>("/admin/menu");
  const menu = useMenu();
  const [busy, setBusy] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<unknown>) {
    setBusy(key);
    try {
      await action();
      toast.success(text.saved);
      list.reload();
      menu.reload();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusy(null);
    }
  }

  function update(item: AdminMenuItem, change: Partial<AdminMenuItem>) {
    return run(item.key, () => api(`/admin/menu/${item.key}`, { method: "PUT", body: settingsOf({ ...item, ...change }) }));
  }

  function reorder(group: AdminMenuItem["group"], keys: string[], index: number, delta: -1 | 1) {
    return run(`${group}-order`, () => api("/admin/menu/order", { method: "PUT", body: { group, keys: moved(keys, index, delta) } }));
  }

  return (
    <div className="flex flex-col gap-8">
      <p className="max-w-3xl text-desc text-muted-foreground">{t.groupsHint}</p>
      {list.error && <LoadError locale={locale} message={list.error} onRetry={list.reload} />}
      {MENU_GROUPS.map((group) => {
        const items = itemsOf(list.data ?? [], group);
        const keys = items.map((item) => item.key);
        const isReordering = busy === `${group}-order`;
        return (
          <section key={group} className="flex flex-col gap-3" aria-labelledby={`menu-${group}`}>
            <h2 id={`menu-${group}`} className="text-subhead text-foreground">
              {t.groups[group]}
            </h2>
            <div className="border border-border bg-card">
              <Table>
                <TableHeader className="bg-muted/50 [&_tr]:border-b-0">
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="w-24 pl-5">{t.columns.order}</TableHead>
                    <TableHead>{t.columns.item}</TableHead>
                    <TableHead className="w-20">{t.columns.visible}</TableHead>
                    <TableHead className="hidden w-40 md:table-cell">{t.columns.badge}</TableHead>
                    <TableHead className="w-60 pr-5">{t.columns.audience}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody aria-busy={list.isLoading || isReordering} className={cn("transition-opacity", (list.isLoading || isReordering) && list.data && "opacity-60")}>
                  {!list.data && !list.error && <SkeletonRows columns={COLUMNS} rows={6} />}
                  {items.map((item, index) => {
                    const label = locale === "vi" ? item.labelVi : item.labelEn;
                    const Icon = MENU_ICONS[item.icon];
                    const isBusy = busy === item.key || isReordering;
                    return (
                      <TableRow key={item.key} data-menu-item={item.key} className={cn("hover:bg-transparent", !item.visible && "text-muted-foreground")}>
                        <TableCell className="py-2 pl-5">
                          <div className="flex gap-1">
                            <Button variant="ghost" size="icon-sm" disabled={isBusy || index === 0} aria-label={t.up(label)} title={t.up(label)} onClick={() => reorder(group, keys, index, -1)}>
                              <ArrowUp aria-hidden />
                            </Button>
                            <Button variant="ghost" size="icon-sm" disabled={isBusy || index === items.length - 1} aria-label={t.down(label)} title={t.down(label)} onClick={() => reorder(group, keys, index, 1)}>
                              <ArrowDown aria-hidden />
                            </Button>
                          </div>
                        </TableCell>
                        <TableCell className="py-2 whitespace-normal">
                          <div className="flex items-start gap-3">
                            {Icon && <Icon className="mt-0.5 size-[17px] shrink-0 text-muted-foreground" aria-hidden />}
                            <div className="min-w-0">
                              <p className={cn("text-ui font-medium", item.visible ? "text-foreground" : "text-muted-foreground line-through")}>{label}</p>
                              <p className="text-meta text-muted-foreground">{item.path}</p>
                              {item.flag && <p className="text-meta text-muted-foreground">{t.needsFlag(flagText(text, item.flag).name)}</p>}
                              {item.permission && <p className="text-meta text-muted-foreground">{t.needsPermission(item.permission)}</p>}
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="py-2">
                          <Switch checked={item.visible} disabled={isBusy} aria-label={t.show(label)} onCheckedChange={(visible) => update(item, { visible })} />
                        </TableCell>
                        <TableCell className="hidden py-2 md:table-cell">
                          <Select value={item.badge ?? NO_BADGE} disabled={isBusy} onValueChange={(value) => update(item, { badge: value === NO_BADGE ? null : (value as MenuBadge) })}>
                            <SelectTrigger aria-label={t.badge(label)} className="h-9 w-28 bg-card">
                              <SelectValue>{item.badge ? BADGE_LABELS[locale][item.badge] : t.noBadge}</SelectValue>
                            </SelectTrigger>
                            <SelectContent align="start">
                              <SelectItem value={NO_BADGE}>{t.noBadge}</SelectItem>
                              {BADGES.map((badge) => (
                                <SelectItem key={badge} value={badge}>
                                  {BADGE_LABELS[locale][badge]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                        <TableCell className="py-2 pr-5">
                          <Select value={item.audience} disabled={isBusy} onValueChange={(value) => update(item, { audience: value as Audience })}>
                            <SelectTrigger aria-label={t.audience(label)} className="h-9 w-52 max-w-full bg-card">
                              <SelectValue>{text.audiences[item.audience]}</SelectValue>
                            </SelectTrigger>
                            <SelectContent align="start">
                              {AUDIENCES.map((audience) => (
                                <SelectItem key={audience} value={audience}>
                                  {text.audiences[audience]}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
