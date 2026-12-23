"use client";

import { Loader2, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Textarea } from "@/components/ui/textarea";
import { api, type AdminRole, type PermissionInfo } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { has, maxGrantableRank, validateDraft, type Actor } from "./rbac";
import { adminStrings, permissionLabel, roleLabel } from "./strings";
import { errorMessage } from "./use-resource";

// Nút chỉ có chữ đang gửi: spinner đè giữa, chữ giữ chỗ để nút không đổi bề rộng.
function BusyLabel({ isBusy, children }: { isBusy: boolean; children: ReactNode }) {
  return (
    <>
      <span className={cn(isBusy && "invisible")}>{children}</span>
      {isBusy && <Loader2 className="absolute size-4 animate-spin" aria-hidden />}
    </>
  );
}

// Tạo hoặc sửa vai trò. Hạng bị chặn dưới hạng của người sửa; quyền mình không có thì khoá kèm lý do.
export function RoleDialog({ locale, actor, role, roles, permissions, onClose, onSaved }: { locale: Locale; actor: Actor; role?: AdminRole; roles: AdminRole[]; permissions: PermissionInfo[]; onClose: () => void; onSaved: () => void }) {
  const text = adminStrings(locale);
  const t = text.rbac;
  const isCreate = !role;
  const rankLocked = Boolean(role?.system);
  const maxRank = Math.max(maxGrantableRank(actor), 0);
  const [key, setKey] = useState("");
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [rank, setRank] = useState(role?.rank ?? Math.min(20, maxRank));
  const [granted, setGranted] = useState<Set<string>>(new Set(role?.permissions ?? []));
  const [isTouched, setTouched] = useState(false);
  const [isBusy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const errors = validateDraft({ key, name, rank }, { isCreate, maxRank, takenKeys: roles.map((item) => item.key), rankLocked });
  const shownErrors = isTouched ? errors : {};

  function toggle(permission: string, isChecked: boolean) {
    setGranted((previous) => {
      const next = new Set(previous);
      if (isChecked) next.add(permission);
      else next.delete(permission);
      return next;
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (Object.keys(errors).length > 0 || isBusy) return;
    setBusy(true);
    setServerError(null);
    const chosen = permissions.map((permission) => permission.key).filter((permission) => granted.has(permission));
    try {
      if (isCreate) {
        await api("/admin/roles", { method: "POST", body: { key, name: name.trim(), description: description.trim(), rank, permissions: chosen } });
      } else {
        await api(`/admin/roles/${role.id}`, { method: "PATCH", body: { name: name.trim(), description: description.trim(), ...(rankLocked ? {} : { rank }), permissions: chosen } });
      }
      onSaved();
    } catch (cause) {
      setServerError(errorMessage(cause));
      setBusy(false);
    }
  }

  const fieldError = (message?: string) => message && <p className="text-sm text-destructive">{message}</p>;

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col gap-0 p-0 sm:max-w-lg" onInteractOutside={(event) => event.preventDefault()}>
        <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
          <div className="px-6 pt-6 pr-12">
            <DialogTitle className="text-lg leading-7 font-semibold">{isCreate ? t.dialogCreate : t.dialogEdit(roleLabel(text, role.key, role.name))}</DialogTitle>
            <DialogDescription className="mt-2 text-sm/6 text-pretty">{t.dialogBody}</DialogDescription>
          </div>

          <div className="scrollbar-clean flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto px-6 py-5">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="role-name">{t.name}</Label>
              <Input id="role-name" value={name} maxLength={64} onChange={(event) => setName(event.target.value)} aria-invalid={Boolean(shownErrors.name)} placeholder={locale === "vi" ? "Người duyệt bài" : "Reviewer"} />
              {fieldError(shownErrors.name && t.errors[shownErrors.name])}
            </div>

            {isCreate && (
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="role-key">{t.key}</Label>
                <Input
                  id="role-key"
                  value={key}
                  maxLength={32}
                  autoCapitalize="characters"
                  spellCheck={false}
                  onChange={(event) => setKey(event.target.value.toUpperCase().replace(/[\s-]+/g, "_"))}
                  aria-invalid={Boolean(shownErrors.key)}
                  aria-describedby="role-key-hint"
                  placeholder="REVIEWER"
                />
                {fieldError(shownErrors.key && t.errors[shownErrors.key])}
                <p id="role-key-hint" className="text-xs leading-5 text-muted-foreground">
                  {t.keyHint}
                </p>
              </div>
            )}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="role-description">{t.description}</Label>
              <Textarea id="role-description" value={description} maxLength={500} onChange={(event) => setDescription(event.target.value)} placeholder={t.descriptionPlaceholder} className="min-h-20" />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="role-rank">{t.rank}</Label>
              <div className="flex items-center gap-4">
                <Slider className="flex-1" min={0} max={rankLocked ? Math.max(rank, maxRank) : maxRank} step={1} value={[rank]} onValueChange={([value]) => setRank(value)} disabled={rankLocked} thumbLabel={t.rank} />
                <Input
                  id="role-rank"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={maxRank}
                  value={Number.isNaN(rank) ? "" : rank}
                  onChange={(event) => setRank(event.target.value === "" ? Number.NaN : Number(event.target.value))}
                  disabled={rankLocked}
                  aria-invalid={Boolean(shownErrors.rank)}
                  aria-describedby="role-rank-hint"
                  className="w-20 text-right tabular-nums"
                />
              </div>
              {fieldError(shownErrors.rank && t.errors[shownErrors.rank])}
              <p id="role-rank-hint" className="text-xs leading-5 text-muted-foreground">
                {rankLocked ? t.rankLocked : t.rankHint(maxRank)}
              </p>
            </div>

            <fieldset className="flex flex-col gap-1.5">
              <legend className="mb-1.5 text-sm font-medium text-foreground">{t.permissions}</legend>
              <ul className="divide-y divide-border border-y border-border">
                {permissions.map((permission) => {
                  const isLacking = !has(actor, permission.key);
                  const id = `perm-${permission.key}`;
                  return (
                    <li key={permission.key} className="flex items-start gap-3 py-2.5">
                      <Checkbox id={id} className="mt-0.5" checked={granted.has(permission.key)} disabled={isLacking} onCheckedChange={(value) => toggle(permission.key, value === true)} aria-describedby={isLacking ? `${id}-why` : undefined} />
                      <div className="min-w-0 flex-1">
                        <Label htmlFor={id} className={cn("cursor-pointer text-sm font-normal text-foreground", isLacking && "cursor-not-allowed text-muted-foreground")}>
                          {permissionLabel(text, permission.key, permission.description)}
                        </Label>
                        <p className="text-xs text-muted-foreground">{permission.key}</p>
                        {isLacking && (
                          <p id={`${id}-why`} className="text-xs text-muted-foreground">
                            {t.lacking}
                          </p>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </fieldset>

            {serverError && (
              <p role="alert" className="rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
                {serverError}
              </p>
            )}
          </div>

          <div className="flex flex-col-reverse gap-2 border-t border-border px-6 py-4 sm:flex-row sm:justify-end">
            <DialogClose asChild>
              <Button type="button" variant="secondary" className="h-11 md:h-10">
                {t.cancel}
              </Button>
            </DialogClose>
            <Button type="submit" className="relative h-11 md:h-10" aria-disabled={isBusy} aria-busy={isBusy}>
              <BusyLabel isBusy={isBusy}>{isCreate ? t.create : t.save}</BusyLabel>
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Xác nhận xoá: hộp đỏ (I4, việc mất dữ liệu). Còn thành viên thì nói cách gỡ và khoá nút; lời mời đang chờ để server báo 409.
export function DeleteRoleDialog({ locale, role, onClose, onDeleted }: { locale: Locale; role: AdminRole; onClose: () => void; onDeleted: () => void }) {
  const text = adminStrings(locale);
  const t = text.rbac;
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasMembers = role.members > 0;
  const label = roleLabel(text, role.key, role.name);

  async function confirm() {
    if (isBusy) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/admin/roles/${role.id}`, { method: "DELETE" });
      onDeleted();
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent role="alertdialog" showCloseButton={false} className="grid-cols-[minmax(0,1fr)] gap-0 p-6 sm:max-w-md" onOpenAutoFocus={(event) => {
        event.preventDefault();
        (event.currentTarget as HTMLElement).querySelector<HTMLButtonElement>("[data-cancel]")?.focus();
      }}>
        <div className="grid grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-4">
          <span className="flex size-10 items-center justify-center bg-rose-500/10 text-rose-700 dark:text-rose-300">
            <Trash2 className="size-5" aria-hidden />
          </span>
          <DialogTitle className="text-lg leading-7 font-semibold">{t.deleteTitle}</DialogTitle>
          <div className="col-span-2 mt-2 min-w-0 sm:col-span-1 sm:col-start-2 sm:mt-0.5">
            <DialogDescription className="text-sm/6">
              <span className="font-medium text-foreground">{label}</span> ({role.key}) {t.deleteBody}
            </DialogDescription>
            {hasMembers && <p className="mt-3 rounded-lg bg-warning-bg px-3 py-2 text-sm/6 text-foreground">{t.deleteMembers(role.members)}</p>}
            {error && (
              <p role="alert" className="mt-3 rounded-lg bg-destructive/10 px-3 py-2 text-sm/6 text-destructive">
                {error}
              </p>
            )}
          </div>
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <DialogClose asChild>
            <Button type="button" variant="secondary" data-cancel className="h-11 md:h-10">
              {t.cancel}
            </Button>
          </DialogClose>
          <Button type="button" variant="ghost" className="relative h-11 bg-rose-500/10 text-rose-700 hover:bg-rose-500/15 md:h-10 dark:text-rose-300" disabled={hasMembers} aria-busy={isBusy} onClick={confirm}>
            <BusyLabel isBusy={isBusy}>{t.deleteConfirm}</BusyLabel>
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
