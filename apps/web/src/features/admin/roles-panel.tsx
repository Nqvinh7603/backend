"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminRole, type PermissionInfo } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { byRankDesc, canDeleteRole, canEditRole, canToggle, has, maxGrantableRank, toggled, type Actor } from "./rbac";
import { DeleteRoleDialog, RoleDialog } from "./role-dialogs";
import { adminStrings, permissionLabel, roleLabel } from "./strings";
import { errorMessage } from "./use-resource";
import { useScrollFade } from "./use-scroll-fade";

const AREA_ORDER = ["PEOPLE", "ORDERS", "CONTENT", "EMAIL", "ACCESS", "SYSTEM"];

// Hàng của ma trận theo nhóm (thứ tự của Permission.Area ở API); quyền chưa có nhóm xuống cuối.
export function permissionGroups(permissions: readonly PermissionInfo[]): [string, PermissionInfo[]][] {
  const groups = new Map<string, PermissionInfo[]>();
  for (const permission of permissions) {
    const area = permission.area ?? "SYSTEM";
    groups.set(area, [...(groups.get(area) ?? []), permission]);
  }
  return [...groups.entries()].sort(([a], [b]) => (AREA_ORDER.indexOf(a) + 1 || 99) - (AREA_ORDER.indexOf(b) + 1 || 99));
}

type Editing = { mode: "create" } | { mode: "edit"; role: AdminRole } | null;

// Tab Vai trò: danh sách vai trò, ma trận vai trò × quyền theo nhóm (bấm ô để cấp / bỏ, lưu ngay), và (nếu có
// roles.manage) tạo, sửa, xoá vai trò tuỳ chỉnh. Server vẫn kiểm từng thay đổi (hạng, quyền mình có, quyền chỉ của
// chủ sở hữu, không tự sửa vai trò của mình) và ghi nhật ký.
export function RolesPanel({ locale, actor, roles, permissions, error, onChanged }: { locale: Locale; actor: Actor; roles: AdminRole[] | undefined; permissions: PermissionInfo[]; error?: string; onChanged: () => void }) {
  const text = adminStrings(locale);
  const t = text.rbac;
  const canManage = has(actor, "roles.manage");
  const sorted = byRankDesc(roles ?? []);
  const [editing, setEditing] = useState<Editing>(null);
  const [deleting, setDeleting] = useState<AdminRole | null>(null);
  const { ref: matrixRef, style: matrixStyle } = useScrollFade<HTMLDivElement>({ onlyEnd: true });
  const formatCount = (value: number) => value.toLocaleString(locale === "vi" ? "vi-VN" : "en-US");
  const [busyRole, setBusyRole] = useState<number | null>(null);

  async function toggle(role: AdminRole, permission: string, isOn: boolean) {
    setBusyRole(role.id);
    try {
      await api(`/admin/roles/${role.id}`, { method: "PATCH", body: { permissions: toggled(role.permissions, permission, isOn) } });
      toast.success(t.matrixSaved(roleLabel(text, role.key, role.name)));
      onChanged();
    } catch (cause) {
      toast.error(errorMessage(cause));
    } finally {
      setBusyRole(null);
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-sm text-muted-foreground">{roles ? t.count(roles.length) : " "}</span>
          {canManage && maxGrantableRank(actor) >= 0 && (
            <Button className="ml-auto" onClick={() => setEditing({ mode: "create" })}>
              <Plus />
              {t.create}
            </Button>
          )}
        </div>
        {!canManage && <p className="text-sm text-muted-foreground">{t.readOnly}</p>}
        {error && (
          <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
            {t.loadFailed} {error}
          </p>
        )}

        <div className="overflow-x-auto border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{t.role}</TableHead>
                <TableHead className="hidden text-right md:table-cell">{t.rank}</TableHead>
                <TableHead className="hidden text-right md:table-cell">{t.members}</TableHead>
                <TableHead className="hidden md:table-cell">{t.kind}</TableHead>
                {canManage && <TableHead className="pr-5" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {!roles && !error && (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 pl-5">
                    <div className="h-5 w-48 animate-pulse bg-muted" />
                  </TableCell>
                </TableRow>
              )}
              {roles?.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="py-10 text-center text-sm text-muted-foreground">
                    {t.empty}
                  </TableCell>
                </TableRow>
              )}
              {sorted.map((role) => (
                <TableRow key={role.id} data-role={role.key} className="hover:bg-transparent">
                  <TableCell className="max-w-[26rem] py-3 pl-5 whitespace-normal">
                    <p className="text-sm font-medium text-foreground">{roleLabel(text, role.key, role.name)}</p>
                    <p className="flex flex-wrap gap-x-3 text-xs text-muted-foreground">
                      <span>{role.key}</span>
                      <span className="md:hidden">{role.system ? t.system : t.custom}</span>
                    </p>
                    {role.description && <p className="mt-1 text-sm leading-6 text-muted-foreground">{role.description}</p>}
                    {/* Dưới md cột hạng và thành viên gộp vào đây để bảng không phải cuộn ngang. */}
                    <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted-foreground md:hidden">
                      <span>
                        {t.rank} <span className="text-foreground tabular-nums">{role.rank}</span>
                      </span>
                      <span>
                        {t.members} <span className="text-foreground tabular-nums">{formatCount(role.members)}</span>
                      </span>
                    </p>
                  </TableCell>
                  <TableCell className="hidden text-right text-sm tabular-nums md:table-cell">{role.rank}</TableCell>
                  <TableCell className="hidden text-right text-sm tabular-nums md:table-cell">{formatCount(role.members)}</TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{role.system ? t.system : t.custom}</TableCell>
                  {canManage && (
                    <TableCell className="pr-5 text-right whitespace-nowrap">
                      <div className="flex flex-col items-end gap-2 sm:flex-row sm:justify-end">
                        {canEditRole(actor, role) && (
                          <Button variant="outline" size="sm" aria-label={`${t.edit} ${role.name}`} onClick={() => setEditing({ mode: "edit", role })}>
                            {t.edit}
                          </Button>
                        )}
                        {canDeleteRole(actor, role) && (
                          <Button variant="ghost" size="sm" aria-label={`${t.delete} ${role.name}`} className="bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300" onClick={() => setDeleting(role)}>
                            {t.delete}
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </section>

      {sorted.length > 0 && permissions.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="permission-matrix">
          <div>
            <h2 id="permission-matrix" className="text-base font-bold text-foreground">
              {t.matrix}
            </h2>
            <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{t.matrixHint}</p>
          </div>
          <div className="border border-border bg-card">
            <Table containerProps={{ ref: matrixRef, style: matrixStyle, className: "scrollbar-clean" }}>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 z-10 bg-card pl-5 align-bottom">{t.permission}</TableHead>
                  {sorted.map((role) => (
                    <TableHead key={role.id} scope="col" title={roleLabel(text, role.key, role.name)} className="h-auto max-w-40 min-w-24 py-2.5 text-center align-bottom leading-5 whitespace-normal">
                      <span className="line-clamp-3">{roleLabel(text, role.key, role.name)}</span>
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              {permissionGroups(permissions).map(([area, rows]) => (
                <TableBody key={area}>
                  <TableRow className="hover:bg-transparent">
                    <TableCell colSpan={sorted.length + 1} className="sticky left-0 bg-muted/50 py-2 pl-5 text-label text-muted-foreground">
                      {t.areas[area] ?? area}
                    </TableCell>
                  </TableRow>
                  {rows.map((permission) => (
                    <TableRow key={permission.key}>
                      <TableCell scope="row" className="sticky left-0 z-10 bg-card py-2.5 pl-5 [tr:hover_&]:bg-item-hover">
                        <p className="text-sm text-foreground">{permissionLabel(text, permission.key, permission.description)}</p>
                        <p className="text-xs text-muted-foreground">
                          {permission.key}
                          {permission.ownerOnly && <span className="ml-2 text-warning">{t.ownerOnly}</span>}
                        </p>
                      </TableCell>
                      {sorted.map((role) => {
                        const isGranted = role.permissions.includes(permission.key);
                        const label = t.grant(permissionLabel(text, permission.key, permission.description), roleLabel(text, role.key, role.name));
                        return (
                          <TableCell key={role.id} className="text-center">
                            <Checkbox
                              checked={isGranted}
                              disabled={busyRole !== null || !canToggle(actor, role, permission)}
                              aria-label={label}
                              title={label}
                              onCheckedChange={(value) => toggle(role, permission.key, value === true)}
                            />
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  ))}
                </TableBody>
              ))}
            </Table>
          </div>
        </section>
      )}

      {editing && (
        <RoleDialog
          key={editing.mode === "edit" ? editing.role.id : "new"}
          locale={locale}
          actor={actor}
          role={editing.mode === "edit" ? editing.role : undefined}
          roles={roles ?? []}
          permissions={permissions}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            onChanged();
          }}
        />
      )}
      {deleting && (
        <DeleteRoleDialog
          locale={locale}
          role={deleting}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null);
            onChanged();
          }}
        />
      )}
    </div>
  );
}
