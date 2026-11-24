"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, type AdminRole, type Invite } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { assignableRoles, type Actor } from "./rbac";
import { adminStrings, roleLabel } from "./strings";
import { errorMessage, useResource } from "./use-resource";

type Status = "pending" | "accepted" | "revoked" | "expired";
const STATUSES: Status[] = ["pending", "accepted", "revoked", "expired"];

// Mời người dùng: email + vai trò → link dùng một lần, hạn 7 ngày. Chỉ mời được với vai trò xếp dưới mình (server kiểm lại).
export function InvitesPanel({ locale, actor, roles }: { locale: Locale; actor: Actor; roles: AdminRole[] }) {
  const text = adminStrings(locale);
  const options = assignableRoles(actor, roles);
  const [email, setEmail] = useState("");
  const [pickedRoleId, setRoleId] = useState<string | null>(null);
  const [status, setStatus] = useState<Status>("pending");
  const { data: invites = [], error: loadError, reload } = useResource<Invite[]>(`/admin/invites?status=${status}`);
  const [created, setCreated] = useState<Invite | null>(null);
  const [isCopied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Mặc định là vai trò thấp nhất (thường là Thành viên) để lỡ tay bấm gửi cũng không cấp quyền rộng.
  const roleId = pickedRoleId ?? (options.length ? String(options[options.length - 1].id) : "");

  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      setCreated(await api<Invite>("/admin/invites", { method: "POST", body: { email: email.trim(), roleId: Number(roleId) } }));
      setEmail("");
      setCopied(false);
      setError(null);
      reload();
    } catch (cause) {
      setError(errorMessage(cause));
    }
  }

  async function revoke(invite: Invite) {
    try {
      await api(`/admin/invites/${invite.id}`, { method: "DELETE" });
      setError(null);
    } catch (cause) {
      setError(errorMessage(cause));
    }
    reload();
  }

  const dateFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium" });

  return (
    <div className="grid gap-5 xl:grid-cols-[22rem_minmax(0,1fr)]">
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
        <p className="text-xs leading-5 text-muted-foreground">{text.invites.hint}</p>
        <Button type="submit" className="h-11 md:h-10" disabled={!roleId}>
          {text.invites.send}
        </Button>
        {created?.link && (
          <div className="bg-success-bg p-3 text-sm">
            <p className="text-success">{text.invites.created(created.email)}</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate bg-card px-2 py-1 text-xs">{created.link}</code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  void navigator.clipboard.writeText(created.link!);
                  setCopied(true);
                }}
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
            <TableBody>
              {invites.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="py-10 text-center text-sm text-muted-foreground">
                    {text.invites.empty}
                  </TableCell>
                </TableRow>
              )}
              {invites.map((invite) => (
                <TableRow key={invite.id}>
                  <TableCell className="pl-5 text-sm font-medium">{invite.email}</TableCell>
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
      </div>
    </div>
  );
}
