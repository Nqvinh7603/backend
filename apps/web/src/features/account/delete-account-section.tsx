"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ApiError, api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import { STORAGE_KEY } from "@/features/progress/schema";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { confirmWord, deleteErrorCode, googleReauthHref, isConfirmed, isStaffRole, reauthMode } from "./delete-account";
import { deleteStrings } from "./delete-strings";

type Status = { kind: "idle" } | { kind: "working" } | { kind: "done" } | { kind: "error"; message: string };

const formatDay = (locale: Locale, iso: string) => new Intl.DateTimeFormat(intlLocale(locale), { timeZone: "Asia/Ho_Chi_Minh", dateStyle: "medium" }).format(new Date(iso));

// Vừa đăng nhập lại bằng Google để xoá: API đưa về /me/?reauth=1#delete-account.
function cameBackFromReauth() {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).get("reauth") === "1";
}

// Khối cuối trang Tiến độ (/me): bấm nút mới mở ra danh sách cái gì bị xoá, cái gì được giữ, Pro còn lại bị huỷ, rồi ô gõ XOA / DELETE
// và bước xác thực lại (mật khẩu, hoặc đăng nhập Google lại trong 10 phút). Xoá xong: xoá tiến độ trong trình duyệt, về trang chủ.
export function DeleteAccountSection({ locale }: { locale: Locale }) {
  const text = deleteStrings(locale);
  const { user, realUser, isLoading } = useCurrentUser();
  const [isFresh] = useState(cameBackFromReauth);
  const [isOpen, setOpen] = useState(isFresh);
  const [typed, setTyped] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<Status>({ kind: "idle" });
  // Đang đăng nhập hộ người khác thì không có khối này (API cũng chặn).
  if (isLoading || !user || !realUser || realUser.impersonation) return null;

  const mode = reauthMode(realUser);
  const word = confirmWord(locale);
  const isStaff = isStaffRole(realUser.role);
  const canSubmit = isConfirmed(typed, locale) && (mode !== "password" || password.length > 0) && status.kind !== "working" && status.kind !== "done";
  const proUntil = realUser.tier === "PRO" && realUser.proExpiresAt ? text.pro(formatDay(locale, realUser.proExpiresAt)) : text.proNone;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!canSubmit) return;
    setStatus({ kind: "working" });
    try {
      await api<void>("/me/account", { method: "DELETE", body: mode === "password" ? { confirm: typed.trim(), password } : { confirm: typed.trim() } });
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Trình duyệt chặn bộ nhớ: tài khoản vẫn đã xoá, tiến độ cục bộ người dùng tự xoá được.
      }
      setStatus({ kind: "done" });
      window.location.assign(locale === "en" ? "/en/" : "/");
    } catch (cause) {
      const code = cause instanceof ApiError ? deleteErrorCode(cause.code) : "other";
      setStatus({ kind: "error", message: text.errors[code] });
    }
  }

  return (
    <section id="delete-account" className="scroll-mt-20 px-4 pb-12 sm:px-8">
      <div className="mx-auto flex max-w-[44rem] flex-col gap-4 border border-border bg-card p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-item text-foreground">{text.title}</h2>
          <p className="text-desc text-muted-foreground">{text.lead}</p>
        </div>
        {isOpen && !isStaff && (
          <div className="flex flex-col gap-2 text-desc text-foreground">
            <p>{text.deleted}</p>
            <ul className="flex list-disc flex-col gap-1 pl-5">
              {text.deletedItems.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
            <p className="font-medium">{proUntil}</p>
            <p className="text-muted-foreground">{text.kept}</p>
          </div>
        )}

        {isStaff ? (
          <p role="note" className="border-t border-border pt-4 text-desc text-muted-foreground">
            {text.staff}
          </p>
        ) : !isOpen ? (
          <div className="border-t border-border pt-4">
            <Button type="button" variant="destructive" onClick={() => setOpen(true)} aria-controls="delete-account-form">
              {text.open}
            </Button>
          </div>
        ) : (
          <form id="delete-account-form" onSubmit={submit} className="flex flex-col gap-4 border-t border-border pt-4">
            {mode !== "password" && (
              <div className="flex flex-col gap-2">
                <p className="text-desc text-foreground">{isFresh ? text.googleFresh : mode === "github" ? text.githubHint : text.googleHint}</p>
                {!isFresh && (
                  <Button asChild variant="outline" className="w-fit">
                    <a href={googleReauthHref(locale, mode)}>{mode === "github" ? text.githubButton : text.googleButton}</a>
                  </Button>
                )}
              </div>
            )}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="delete-confirm" className="text-ui font-medium text-foreground">
                {text.typeLabel(word)}
              </label>
              <Input id="delete-confirm" value={typed} onChange={(event) => setTyped(event.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder={word} className="sm:max-w-80" />
            </div>
            {mode === "password" && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="delete-password" className="text-ui font-medium text-foreground">
                  {text.passwordLabel}
                </label>
                <Input id="delete-password" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" className="sm:max-w-80" />
              </div>
            )}
            {status.kind === "error" && (
              <p role="alert" className="text-sm text-destructive">
                {status.message}
              </p>
            )}
            {status.kind === "done" && (
              <p role="status" className="text-sm text-success">
                {text.done}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button type="submit" variant="destructive" disabled={!canSubmit}>
                {status.kind === "working" ? text.working : text.submit}
              </Button>
              <Button type="button" variant="ghost" onClick={() => { setOpen(false); setTyped(""); setPassword(""); setStatus({ kind: "idle" }); }}>
                {text.cancel}
              </Button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
