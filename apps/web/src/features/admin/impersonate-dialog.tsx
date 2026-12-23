"use client";

import { LogIn } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { ImpersonationInfo } from "@/features/access/impersonation";
import { api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { errorMessage } from "./use-resource";

// Xác nhận "Đăng nhập với tư cách người này" (chỉ OWNER, features/access/impersonation.ts). Sau khi API đổi phiên, về trang chủ
// bằng một lần tải trang đầy đủ, để proxy và /api/me dựng lại theo tài khoản mới.
const TEXT = {
  vi: {
    action: "Đăng nhập với tư cách người này",
    title: (name: string) => `Đăng nhập với tư cách ${name}?`,
    body: "Mọi thao tác sẽ ghi dưới tên người này và được lưu nhật ký.",
    limits: "Tối đa 30 phút. Không đổi được email, mật khẩu, thanh toán, bình luận hay trang quản trị trong lúc này.",
    cancel: "Huỷ",
    confirm: "Đăng nhập",
  },
  en: {
    action: "Sign in as this person",
    title: (name: string) => `Sign in as ${name}?`,
    body: "Everything you do will be recorded under this person's name and logged.",
    limits: "At most 30 minutes. Email, password, payments, comments and admin pages are blocked meanwhile.",
    cancel: "Cancel",
    confirm: "Sign in",
  },
} satisfies Record<Locale, unknown>;

export function impersonateLabel(locale: Locale) {
  return TEXT[locale].action;
}

export function ImpersonateDialog({ locale, person, onClose }: { locale: Locale; person: { id: number; name?: string | null; email: string }; onClose: () => void }) {
  const t = TEXT[locale];
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const name = person.name || person.email;

  async function confirm() {
    if (isBusy) return;
    setBusy(true);
    setError(null);
    try {
      await api<ImpersonationInfo>(`/admin/people/${person.id}/impersonate`, { method: "POST" });
      location.assign(locale === "en" ? "/en/" : "/");
    } catch (cause) {
      setError(errorMessage(cause));
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && !isBusy && onClose()}>
      <DialogContent className="gap-0 p-0 sm:max-w-md">
        <div className="px-6 pt-6 pr-12">
          <DialogTitle className="text-lg leading-7 font-semibold break-words">{t.title(name)}</DialogTitle>
          <DialogDescription className="mt-2 text-sm/6 font-medium text-pretty text-foreground">{t.body}</DialogDescription>
          <p className="mt-2 text-sm/6 text-pretty text-muted-foreground">{t.limits}</p>
          <p className="mt-3 truncate font-mono text-meta text-muted-foreground" title={person.email}>
            {person.email}
          </p>
          {error && (
            <p role="alert" className="mt-4 rounded-lg bg-destructive/10 px-4 py-3 text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <div className="mt-6 flex flex-col-reverse gap-2 border-t border-border px-6 py-4 sm:flex-row sm:justify-end">
          <DialogClose asChild>
            <Button type="button" variant="secondary" className="h-11 md:h-10" disabled={isBusy}>
              {t.cancel}
            </Button>
          </DialogClose>
          <Button type="button" variant="destructive" className="h-11 md:h-10" aria-busy={isBusy} disabled={isBusy} onClick={confirm}>
            <LogIn aria-hidden />
            {t.confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
