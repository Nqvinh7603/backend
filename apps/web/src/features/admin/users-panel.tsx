"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminRole, type AdminUser, type Page, type UserStatus } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { useUrlParams } from "@/lib/url-state";
import { useSearchField } from "@/lib/use-search-field";
import { cn } from "@/lib/utils";
import { EmptyRow, FilterChips, FilterMenu, SkeletonRows, TablePagination, ToolbarSearch, type ActiveFilter, type FilterSection } from "./data-table";
import { LoadError } from "./list-states";
import { assignableRoles, byRankDesc, canChangeUserRole, canChangeUserStatus, type Actor } from "./rbac";
import { adminStrings, roleLabel } from "./strings";
import { ALL_ROWS, DEFAULT_PAGE_SIZE, FETCH_ALL_SIZE, pageCount, readPageSize, readTablePage } from "./table-state";
import { errorMessage } from "./use-resource";

const DEFAULTS = { role: "all", status: "all", page: "1", size: String(DEFAULT_PAGE_SIZE) };

// "Tất cả": lô FETCH_ALL_SIZE (trần của API), đi tiếp trang sau tới khi đủ tổng.
async function fetchAllUsers(base: URLSearchParams) {
  const items: AdminUser[] = [];
  for (let index = 0; ; index++) {
    const request = new URLSearchParams(base);
    request.set("size", String(FETCH_ALL_SIZE));
    request.set("page", String(index));
    const page = await api<Page<AdminUser>>(`/admin/users?${request}`);
    items.push(...page.items);
    if (!page.items.length || items.length >= page.total) return { ...page, items, page: 0 };
  }
}

// Danh sách người dùng. Đổi vai trò cần roles.assign, khoá tài khoản cần users.manage, và chỉ với người xếp dưới mình.
export function UsersPanel({ locale, actor, roles }: { locale: Locale; actor: Actor; roles: AdminRole[] }) {
  const text = adminStrings(locale);
  const options = assignableRoles(actor, roles);
  // Bộ lọc, trang và số dòng trong URL (/admin/users/?q=&role=&status=&page=&size=); ô tìm ghi sau khi ngừng gõ.
  const [params, setParams] = useUrlParams();
  const query = params.get("q") ?? "";
  const role = params.get("role") || "all";
  const status = params.get("status") || "all";
  const size = readPageSize(params);
  const pageParam = readTablePage(params, size);
  const search = useSearchField(query, (q, mode) => setParams({ q, page: null }, mode));
  const [page, setPage] = useState<Page<AdminUser> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const requestKey = JSON.stringify([query, role, status, size, pageParam, version]);
  const isLoading = loadedKey !== requestKey;
  const [busyId, setBusyId] = useState<number | null>(null);
  // Mỗi lần tải có số thứ tự: câu trả lời về trễ của bộ lọc cũ không đè kết quả của bộ lọc mới.
  const latest = useRef(0);

  useEffect(() => {
    const request = new URLSearchParams();
    if (query.trim()) request.set("query", query.trim());
    if (role !== "all") request.set("role", role);
    if (status !== "all") request.set("status", status);
    if (size !== ALL_ROWS) {
      request.set("size", String(size));
      request.set("page", String(pageParam - 1));
    }
    const id = ++latest.current;
    const key = JSON.stringify([query, role, status, size, pageParam, version]);
    (size === ALL_ROWS ? fetchAllUsers(request) : api<Page<AdminUser>>(`/admin/users?${request}`)).then(
      (result) => {
        if (id !== latest.current) return;
        setPage(result);
        setError(null);
        setLoadedKey(key);
        if (size !== ALL_ROWS && result.total > 0 && pageParam > pageCount(result.total, size)) setParams({ page: pageCount(result.total, size) }, "replace", DEFAULTS);
      },
      (cause: unknown) => {
        if (id !== latest.current) return;
        setError(errorMessage(cause));
        setLoadedKey(key);
      },
    );
  }, [query, role, status, size, pageParam, version, setParams]);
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

  const setFilter = (change: Record<string, string>) => setParams({ ...change, page: null }, "push", DEFAULTS);
  const roleName = (key: string) => {
    const item = roles.find((entry) => entry.key === key);
    return roleLabel(text, key, item?.name);
  };
  const sections: FilterSection[] = [
    { key: "role", label: text.users.role, value: role, onChange: (value) => setFilter({ role: value }), options: [{ value: "all", label: text.users.allRoles }, ...byRankDesc(roles).map((item) => ({ value: item.key, label: roleLabel(text, item.key, item.name) }))] },
    { key: "status", label: text.users.status, value: status, onChange: (value) => setFilter({ status: value }), options: [{ value: "all", label: text.users.allStatus }, { value: "ACTIVE", label: text.status.ACTIVE }, { value: "DISABLED", label: text.status.DISABLED }] },
  ];
  const chips: ActiveFilter[] = [
    ...(query.trim() ? [{ key: "q", label: `“${query.trim()}”`, onRemove: () => search.inputProps.onClear() }] : []),
    ...(role !== "all" ? [{ key: "role", label: `${text.users.role}: ${roleName(role)}`, onRemove: () => setFilter({ role: "all" }) }] : []),
    ...(status !== "all" ? [{ key: "status", label: `${text.users.status}: ${text.status[status as UserStatus] ?? status}`, onRemove: () => setFilter({ status: "all" }) }] : []),
  ];
  function clearFilters() {
    search.inputProps.onClear();
    setParams({ q: null, role: null, status: null, page: null }, "push", DEFAULTS);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <ToolbarSearch locale={locale} id="admin-users-search" {...search.inputProps} placeholder={text.users.search} aria-label={text.users.search} clearLabel={text.clearSearch} />
        <FilterMenu locale={locale} sections={sections} active={chips.filter((chip) => chip.key !== "q").length} />
      </div>
      <FilterChips locale={locale} filters={chips} onClearAll={clearFilters} />

      {error && <LoadError locale={locale} message={error} onRetry={reload} />}

      <div className="border border-border bg-card">
        <Table containerProps={{ className: "max-h-[calc(100dvh-14rem)] min-h-64 overflow-auto" }}>
          <TableHeader className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)] [&_tr]:border-b-0">
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">{text.users.user}</TableHead>
              <TableHead>{text.users.role}</TableHead>
              <TableHead>{text.users.status}</TableHead>
              <TableHead>{text.users.lastLogin}</TableHead>
              <TableHead className="pr-5 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody aria-busy={isLoading} className={cn("transition-opacity", isLoading && page && "opacity-60")}>
            {!page && !error && <SkeletonRows columns={5} />}
            {page?.items.length === 0 && <EmptyRow locale={locale} columns={5} message={text.users.empty} onClear={chips.length ? clearFilters : undefined} />}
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

      {page && <TablePagination locale={locale} page={pageParam} size={size} shown={page.items.length} total={page.total} onPage={(next) => setParams({ page: next }, "push", DEFAULTS)} onSize={(next) => setParams({ size: next, page: null }, "push", DEFAULTS)} />}
    </div>
  );
}
