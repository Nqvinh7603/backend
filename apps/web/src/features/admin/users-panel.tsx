"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { SearchInput } from "@/components/ui/search-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminRole, type AdminUser, type Page, type UserStatus } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { LoadError, TableSkeleton } from "./list-states";
import { assignableRoles, byRankDesc, canChangeUserRole, canChangeUserStatus, type Actor } from "./rbac";
import { adminStrings, roleLabel } from "./strings";
import { errorMessage } from "./use-resource";

// Danh sách người dùng. Đổi vai trò cần roles.assign, khoá tài khoản cần users.manage, và chỉ với người xếp dưới mình.
export function UsersPanel({ locale, actor, roles }: { locale: Locale; actor: Actor; roles: AdminRole[] }) {
  const text = adminStrings(locale);
  const options = assignableRoles(actor, roles);
  // Bộ lọc trong URL (/admin/users/?q=&role=&status=); ô tìm ghi sau khi ngừng gõ, đổi ô chọn là gọi API ngay.
  const [params, setParams] = useUrlParams();
  const query = params.get("q") ?? "";
  const role = params.get("role") || "all";
  const status = params.get("status") || "all";
  const search = useSearchField(query, (q, mode) => setParams({ q }, mode));
  const [page, setPage] = useState<Page<AdminUser> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [busyId, setBusyId] = useState<number | null>(null);
  // Mỗi lần tải có số thứ tự: câu trả lời về trễ của bộ lọc cũ không đè kết quả của bộ lọc mới.
  const latest = useRef(0);

  useEffect(() => {
    const request = new URLSearchParams({ size: "50" });
    if (query.trim()) request.set("query", query.trim());
    if (role !== "all") request.set("role", role);
    if (status !== "all") request.set("status", status);
    const id = ++latest.current;
    api<Page<AdminUser>>(`/admin/users?${request}`).then(
      (result) => {
        if (id !== latest.current) return;
        setPage(result);
        setError(null);
      },
      (cause: unknown) => id === latest.current && setError(errorMessage(cause)),
    );
  }, [query, role, status, version]);
  const reload = () => setVersion((value) => value + 1);

  async function update(user: AdminUser, change: { roleId?: number; status?: UserStatus }) {
    if (busyId !== null) return;
    setBusyId(user.id);
    try {
      await api(`/admin/users/${user.id}`, { method: "PATCH", body: change });
      toast.success(text.saved);
      reload();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusyId(null);
    }
  }

  // Ngày và giờ hai dòng để bảng vừa bề ngang khi menu quản trị đứng cạnh (khu quản trị chia mục).
  const dayFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium" });
  const timeFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { timeStyle: "short" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <SearchInput {...search.inputProps} placeholder={text.users.search} aria-label={text.users.search} clearLabel={text.clearSearch} className="w-full max-w-sm" />
        <Select value={role} onValueChange={(value) => setParams({ role: value }, "push", { role: "all" })}>
          <SelectTrigger aria-label={text.users.role} className="h-10 w-44 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{text.users.allRoles}</SelectItem>
            {byRankDesc(roles).map((item) => (
              <SelectItem key={item.id} value={item.key}>
                {roleLabel(text, item.key, item.name)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={status} onValueChange={(value) => setParams({ status: value }, "push", { status: "all" })}>
          <SelectTrigger aria-label={text.users.status} className="h-10 w-44 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{text.users.allStatus}</SelectItem>
            <SelectItem value="ACTIVE">{text.status.ACTIVE}</SelectItem>
            <SelectItem value="DISABLED">{text.status.DISABLED}</SelectItem>
          </SelectContent>
        </Select>
        {page && (
          <span className="ml-auto text-sm text-muted-foreground tabular-nums" aria-live="polite">
            {text.users.count(page.total)}
          </span>
        )}
      </div>

      {error && <LoadError locale={locale} message={error} onRetry={reload} />}

      {!page && !error && <TableSkeleton />}
      {page && (
      <div className="overflow-x-auto border border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="pl-5">{text.users.user}</TableHead>
              <TableHead>{text.users.role}</TableHead>
              <TableHead>{text.users.status}</TableHead>
              <TableHead>{text.users.lastLogin}</TableHead>
              <TableHead className="pr-5 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {page?.items.length === 0 && (
              <TableRow>
                <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                  {text.users.empty}
                </TableCell>
              </TableRow>
            )}
            {page?.items.map((user) => {
              const isSelf = user.id === actor.id;
              const canSetRole = canChangeUserRole(actor, user) && options.length > 0;
              const canSetStatus = canChangeUserStatus(actor, user);
              const currentLabel = roleLabel(text, user.role, user.roleName);
              return (
                <TableRow key={user.id}>
                  <TableCell className="max-w-56 pl-5">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-9">
                        {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />}
                        <AvatarFallback>{(user.name ?? user.email).slice(0, 1).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground" title={user.name ?? user.email}>
                          {user.name ?? user.email}
                          {isSelf && <span className="ml-2 text-xs font-normal text-muted-foreground">({text.users.you})</span>}
                        </p>
                        <p className="truncate text-xs text-muted-foreground" title={user.email}>{user.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {canSetRole ? (
                      <Select value={String(user.roleId)} disabled={busyId === user.id} onValueChange={(value) => update(user, { roleId: Number(value) })}>
                        <SelectTrigger aria-label={`${text.users.role}: ${user.name ?? user.email}`} className="h-9 w-40 md:h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {/* Vai trò hiện tại có thể chứa quyền mình không có: vẫn hiện để ô chọn không trống, nhưng không chọn lại được. */}
                          {!options.some((item) => item.id === user.roleId) && (
                            <SelectItem value={String(user.roleId)} disabled>
                              {currentLabel}
                            </SelectItem>
                          )}
                          {options.map((item) => (
                            <SelectItem key={item.id} value={String(item.id)}>
                              {roleLabel(text, item.key, item.name)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <span className="text-sm text-foreground">{currentLabel}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <span className={cn("inline-flex items-center gap-1.5 text-sm", user.status === "ACTIVE" ? "text-success" : "text-muted-foreground")}>
                      <span className={cn("size-1.5 rounded-full", user.status === "ACTIVE" ? "bg-success" : "bg-muted-foreground")} />
                      {text.status[user.status]}
                    </span>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground tabular-nums">
                    {user.lastLoginAt ? (
                      <>
                        {dayFormat.format(new Date(user.lastLoginAt))}
                        <span className="block text-meta">{timeFormat.format(new Date(user.lastLoginAt))}</span>
                      </>
                    ) : (
                      text.users.never
                    )}
                  </TableCell>
                  <TableCell className="pr-5 text-right">
                    {canSetStatus && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cn("", user.status === "ACTIVE" && "bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300")}
                        disabled={busyId === user.id}
                        aria-busy={busyId === user.id}
                        onClick={() => update(user, { status: user.status === "ACTIVE" ? "DISABLED" : "ACTIVE" })}
                      >
                        {user.status === "ACTIVE" ? text.users.disable : text.users.enable}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
      )}
    </div>
  );
}
