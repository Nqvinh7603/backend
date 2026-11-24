"use client";

import { Check, Copy } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { api, ApiError, type Invite, type Role } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { adminStrings } from "./strings";

type Status = "pending" | "accepted" | "revoked" | "expired";
const STATUSES: Status[] = ["pending", "accepted", "revoked", "expired"];

// Mời người dùng: email + vai trò → link dùng một lần, hạn 7 ngày. Chỉ OWNER mời được ADMIN.
export function InvitesPanel({ locale, currentRole }: { locale: Locale; currentRole: Role }) {
  const text = adminStrings(locale);
  const roles: Role[] = currentRole === "OWNER" ? ["ADMIN", "EDITOR", "MEMBER"] : ["EDITOR", "MEMBER"];
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("MEMBER");
  const [status, setStatus] = useState<Status>("pending");
  const [invites, setInvites] = useState<Invite[]>([]);
  const [created, setCreated] = useState<Invite | null>(null);
  const [isCopied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setInvites(await api<Invite[]>(`/admin/invites?status=${status}`));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : String(cause));
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    try {
      setCreated(await api<Invite>("/admin/invites", { method: "POST", body: { email: email.trim(), role } }));
      setEmail("");
      setCopied(false);
      setError(null);
      await load();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : String(cause));
    }
  }

  async function revoke(invite: Invite) {
    await api(`/admin/invites/${invite.id}`, { method: "DELETE" }).catch((cause) => setError(String(cause)));
    await load();
  }

  const dateFormat = new Intl.DateTimeFormat(locale === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium" });

  return (
    <div className="grid gap-5 xl:grid-cols-[22rem_minmax(0,1fr)]">
      <form onSubmit={create} className="flex flex-col gap-4 self-start rounded-2xl bg-card p-5 shadow-card ring-1 ring-black/3 dark:ring-white/10">
        <h2 className="text-base font-bold text-foreground">{text.invites.create}</h2>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="invite-email">{text.invites.email}</Label>
          <Input id="invite-email" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="ten@gmail.com" className="h-11 rounded-xl md:h-10" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label>{text.invites.role}</Label>
          <Select value={role} onValueChange={(value) => setRole(value as Role)}>
            <SelectTrigger className="h-11 w-full rounded-xl md:h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {roles.map((item) => (
                <SelectItem key={item} value={item}>
                  {text.roles[item]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs leading-5 text-muted-foreground">{text.invites.hint}</p>
        <Button type="submit" className="h-11 rounded-xl md:h-10">
          {text.invites.send}
        </Button>
        {created?.link && (
          <div className="rounded-xl bg-success-bg p-3 text-sm">
            <p className="text-success">{text.invites.created(created.email)}</p>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-md bg-card px-2 py-1 text-xs">{created.link}</code>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="rounded-lg"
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
        {error && <p className="text-sm text-destructive">{error}</p>}
      </form>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((item) => (
            <button key={item} type="button" onClick={() => setStatus(item)} className={cn("h-9 cursor-pointer rounded-xl px-3.5 text-sm font-medium transition-colors", item === status ? "bg-primary-light text-primary" : "text-muted-foreground hover:bg-item-hover hover:text-foreground")}>
              {text.invites[item]}
            </button>
          ))}
        </div>
        <div className="overflow-x-auto rounded-2xl bg-card shadow-card ring-1 ring-black/3 dark:ring-white/10">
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
                  <TableCell className="text-sm">{text.roles[invite.role]}</TableCell>
                  <TableCell className="text-sm text-muted-foreground tabular-nums">{dateFormat.format(new Date(invite.expiresAt))}</TableCell>
                  <TableCell className="pr-5 text-right">
                    {status === "pending" && (
                      <Button variant="ghost" size="sm" className="rounded-lg bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 dark:text-rose-300" onClick={() => revoke(invite)}>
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
