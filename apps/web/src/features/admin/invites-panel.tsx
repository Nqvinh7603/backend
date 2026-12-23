"use client";

import { Check, Copy, LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminRole, type Page, type ProInvite } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { readEnum, useUrlParams } from "@/lib/url-state";
import { useCopy } from "@/lib/use-copy";
import { cn } from "@/lib/utils";
import { EmptyRow, SkeletonRows, UrlTablePagination } from "./data-table";
import { parseProDays } from "./pro-format";
import { proStrings } from "./pro-strings";
import { assignableRoles, has, type Actor } from "./rbac";
import { adminStrings, roleLabel } from "./strings";
import { PAGE_DEFAULTS, pagingQuery, readPaging } from "./table-state";
import { usePagedList } from "./use-paged-list";
import { errorMessage } from "./use-resource";

type Status = "pending" | "accepted" | "revoked" | "expired";
const STATUSES: Status[] = ["pending", "accepted", "revoked", "expired"];
const COLUMNS = 4;
const INVITES_DEFAULTS = { status: "pending", ...PAGE_DEFAULTS };

// Mời người dùng: email + vai trò → link dùng một lần, hạn 7 ngày. Chỉ mời được với vai trò xếp dưới mình (server kiểm lại).
// Danh sách lời mời lọc ?status= và phân trang ?page=&size= như bảng Người dùng.
export function InvitesPanel({ locale, actor, roles }: { locale: Locale; actor: Actor; roles: AdminRole[] }) {
  const text = adminStrings(locale);
  const proText = proStrings(locale);
  // Kèm Pro: chỉ người có members.approve (server kiểm lại). Ô số ngày để trống = Pro không hết hạn.
  const canGrantPro = has(actor, "members.approve");
  const [withPro, setWithPro] = useState(false);
  const [proDays, setProDays] = useState("");
  const options = assignableRoles(actor, roles);
  const [email, setEmail] = useState("");
  const [pickedRoleId, setRoleId] = useState<string | null>(null);
  const [params, setParams] = useUrlParams();
  const status = readEnum(params, "status", STATUSES, "pending");
  const paging = readPaging(params);
  const setStatus = (next: Status) => setParams({ status: next, page: null }, "push", INVITES_DEFAULTS);
  const list = usePagedList<Page<ProInvite>>(`/admin/invites?${new URLSearchParams({ status, ...pagingQuery(paging) })}`, paging, setParams, INVITES_DEFAULTS);
  const { error: loadError, reload } = list;
  const invites = list.data?.items;
  const [created, setCreated] = useState<ProInvite | null>(null);
  const { isCopied, copy } = useCopy();
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Mặc định là vai trò thấp nhất (thường là Thành viên) để lỡ tay bấm gửi cũng không cấp quyền rộng.
  const roleId = pickedRoleId ?? (options.length ? String(options[options.length - 1].id) : "");

  async function create(event: React.FormEvent) {
    event.preventDefault();
    const days = parseProDays(proDays);
    if (withPro && !days.ok) {
      setError(proText.inviteProInvalid);
      return;
    }
    const pro = canGrantPro && withPro ? { pro: true, proDays: days.ok ? days.days : null } : {};
    if (isBusy) return;
    setBusy(true);
    try {
      setCreated(await api<ProInvite>("/admin/invites", { method: "POST", body: { email: email.trim(), roleId: Number(roleId), ...pro } }));
      setEmail("");
      setWithPro(false);
      setProDays("");
      setError(null);
      reload();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  }

  async function revoke(invite: ProInvite) {
    try {
      await api(`/admin/invites/${invite.id}`, { method: "DELETE" });
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause));
    }
    reload();
  }

  const dateFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-US", { dateStyle: "medium" });

  return (
    <div className="grid gap-5 2xl:grid-cols-[22rem_minmax(0,1fr)]">
      <form onSubmit={create} className="flex flex-col gap-4 self-start bg-card p-5 border border-border">
        <h2 className="text-base font-bold text-foreground">{text.invites.create}</h2>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="invite-email">{text.invites.email}</Label>
          <Input id="invite-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ten@gmail.com" className="h-11 md:h-10" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{text.invites.role}</Label>
          <Select value={roleId} onValueChange={setRoleId}>
            <SelectTrigger aria-label={text.invites.role} className="h-11 w-full md:h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((item) => (
                <SelectItem key={item.id} value={String(item.id)}>
                  {roleLabel(text, item.key, item.name)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {canGrantPro && (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-ui text-foreground">
              <Checkbox checked={withPro} onCheckedChange={(value) => setWithPro(value === true)} />
              {proText.invitePro}
            </label>
            {withPro && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="invite-pro-days">{proText.inviteProDays}</Label>
                <Input id="invite-pro-days" type="number" inputMode="numeric" min={1} max={3650} value={proDays} onChange={(event) => setProDays(event.target.value)} className="h-11 tabular-nums md:h-10" />
              </div>
            )}
          </div>
        )}
        <p className="text-xs leading-5 text-muted-foreground">{text.invites.hint}</p>
        <Button type="submit" className="h-11 md:h-10" disabled={!roleId || isBusy} aria-busy={isBusy}>
          {isBusy && <LoaderCircle className="animate-spin" />}
          {text.invites.send}
        </Button>
        {created?.link && (
          <div className="rounded-lg bg-success-bg p-3 text-sm">
            <p className="text-success">{text.invites.created(created.email)}</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate bg-card px-2 py-1 text-xs" title={created.link}>{created.link}</code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                aria-live="polite"
                onClick={() => void copy(created.link!)}
              >
                {isCopied ? <Check /> : <Copy />}
                {isCopied ? text.invites.copied : text.invites.copy}
              </Button>
            </div>
          </div>
        )}
        {(error ?? loadError) && <p role="alert" className="text-sm text-destructive">{error ?? loadError}</p>}
      </form>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((item) => (
            <button key={item} type="button" onClick={() => setStatus(item)} className={cn("h-9 cursor-pointer px-3.5 text-sm font-medium transition-colors", item === status ? "bg-primary-light text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
              {text.invites[item]}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="pl-5">{text.invites.email}</TableHead>
                <TableHead>{text.invites.role}</TableHead>
                <TableHead>{text.invites.expires}</TableHead>
                <TableHead className="pr-5" />
              </TableRow>
            </TableHeader>
            <TableBody aria-busy={list.isLoading} className={cn("transition-opacity", list.isLoading && invites && "opacity-60")}>
              {!invites && !loadError && <SkeletonRows columns={COLUMNS} rows={4} />}
              {invites?.length === 0 && <EmptyRow locale={locale} columns={COLUMNS} message={text.invites.empty} />}
              {invites?.map((invite) => (
                <TableRow key={invite.id}>
                  <TableCell className="pl-5 text-sm font-medium">
                    {invite.email}
                    {invite.pro && <span className="ml-2 rounded-sm bg-primary-light px-1.5 py-0.5 text-meta font-semibold text-primary">{proText.proDaysBadge(invite.proDays)}</span>}
                  </TableCell>
                  <TableCell className="text-sm">{roleLabel(text, invite.role, invite.roleName)}</TableCell>
                  <TableCell className="text-sm text-muted-foreground tabular-nums">{dateFormat.format(new Date(invite.expiresAt))}</TableCell>
                  <TableCell className="pr-5 text-right">
                    {status === "pending" && (
                      <Button variant="ghost" size="sm" className="bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300" onClick={() => revoke(invite)}>
                        {text.invites.revoke}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        {list.data && <UrlTablePagination locale={locale} paging={paging} shown={list.data.items.length} total={list.data.total} setParams={setParams} defaults={INVITES_DEFAULTS} />}
      </div>
    </div>
  );
}
