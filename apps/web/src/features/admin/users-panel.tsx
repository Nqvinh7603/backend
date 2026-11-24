"use client";

import { Search } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminRole, type AdminUser, type Page, type UserStatus } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { assignableRoles, byRankDesc, canChangeUserRole, canChangeUserStatus, type Actor } from "./rbac";
import { adminStrings, roleLabel } from "./strings";
import { errorMessage } from "./use-resource";

// Danh sách người dùng. Đổi vai trò cần roles.assign, khoá tài khoản cần users.manage, và chỉ với người xếp dưới mình.
export function UsersPanel({ locale, actor, roles }: { locale: Locale; actor: Actor; roles: AdminRole[] }) {
  const text = adminStrings(locale);
  const options = assignableRoles(actor, roles);
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<string>("all");
  const [status, setStatus] = useState<string>("all");
  const [page, setPage] = useState<Page<AdminUser> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ size: "50" });
    if (query.trim()) params.set("query", query.trim());
    if (role !== "all") params.set("role", role);
    if (status !== "all") params.set("status", status);
    try {
      setPage(await api<Page<AdminUser>>(`/admin/users?${params}`));
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }, [query, role, status]);

  useEffect(() => {
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [load]);

  async function update(user: AdminUser, change: { roleId?: number; status?: UserStatus }) {
    try {
      await api(`/admin/users/${user.id}`, { method: "PATCH", body: change });
      await load();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  const dateFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium", timeStyle: "short" });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={text.users.search} className="pl-9" />
        </div>
        <Select value={role} onValueChange={setRole}>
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
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger aria-label={text.users.status} className="h-10 w-44 bg-card">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{text.users.allStatus}</SelectItem>
            <SelectItem value="ACTIVE">{text.status.ACTIVE}</SelectItem>
            <SelectItem value="DISABLED">{text.status.DISABLED}</SelectItem>
          </SelectContent>
        </Select>
        {page && <span className="ml-auto text-sm text-muted-foreground">{text.users.count(page.total)}</span>}
      </div>

      {error && (
        <p role="alert" className="bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </p>
      )}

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
                  <TableCell className="pl-5">
                    <div className="flex items-center gap-3">
                      <Avatar className="size-9">
                        {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt="" />}
                        <AvatarFallback>{(user.name ?? user.email).slice(0, 1).toUpperCase()}</AvatarFallback>
                      </Avatar>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">
                          {user.name ?? user.email}
                          {isSelf && <span className="ml-2 text-xs font-normal text-muted-foreground">({text.users.you})</span>}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell>
                    {canSetRole ? (
                      <Select value={String(user.roleId)} onValueChange={(value) => update(user, { roleId: Number(value) })}>
                        <SelectTrigger aria-label={`${text.users.role}: ${user.name ?? user.email}`} className="h-9 w-44 md:h-9">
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
                  <TableCell className="text-sm text-muted-foreground tabular-nums">{user.lastLoginAt ? dateFormat.format(new Date(user.lastLoginAt)) : text.users.never}</TableCell>
                  <TableCell className="pr-5 text-right">
                    {canSetStatus && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cn("", user.status === "ACTIVE" && "bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300")}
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
    </div>
  );
}
