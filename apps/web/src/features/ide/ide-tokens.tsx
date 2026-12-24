"use client";

import { Check, Copy, KeyRound } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { IMPERSONATION_BLOCKED, impersonationBlockedMessage } from "@/features/access/impersonation";
import { ApiError, api } from "@/features/api/client";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { useCopy } from "@/lib/use-copy";

// Trang /me/ide (02/12/2026): token cá nhân cho plugin IntelliJ / VS Code. Token chỉ dùng được ở /api/code/** (xem đề,
// chạy và nộp bài), hết hạn sau 90 ngày, tối đa 5 cái. Bí mật chỉ hiện một lần ngay sau khi tạo; API chỉ giữ mã băm.

type Token = { id: number; name: string; prefix: string; createdAt: string; expiresAt: string; lastUsedAt: string | null };

const TEXT = {
  vi: {
    createTitle: "Tạo token mới",
    createLead: "Đặt tên theo máy hoặc IDE để sau này dễ nhận ra, ví dụ \"MacBook IntelliJ\".",
    name: "Tên token",
    create: "Tạo token",
    creating: "Đang tạo…",
    newTitle: "Token của bạn",
    newHint: "Chép ngay và dán vào plugin. Token chỉ hiện một lần, đóng trang là không xem lại được.",
    copy: "Chép",
    copied: "Đã chép",
    done: "Đã chép xong",
    listTitle: "Token đang dùng",
    empty: "Chưa có token nào.",
    created: "Tạo",
    lastUsed: "Dùng lần cuối",
    never: "chưa dùng",
    expires: "Hết hạn",
    revoke: "Thu hồi",
    confirm: "Thu hồi?",
    cancel: "Huỷ",
    errors: { conflict: "Đã có 5 token. Thu hồi bớt một cái rồi tạo lại.", generic: "Chưa làm được, thử lại sau ít phút." },
  },
  en: {
    createTitle: "Create a token",
    createLead: "Name it after the machine or IDE so you can recognise it later, e.g. \"MacBook IntelliJ\".",
    name: "Token name",
    create: "Create token",
    creating: "Creating…",
    newTitle: "Your token",
    newHint: "Copy it now and paste it into the plugin. It is shown only once.",
    copy: "Copy",
    copied: "Copied",
    done: "I copied it",
    listTitle: "Active tokens",
    empty: "No tokens yet.",
    created: "Created",
    lastUsed: "Last used",
    never: "never",
    expires: "Expires",
    revoke: "Revoke",
    confirm: "Revoke?",
    cancel: "Cancel",
    errors: { conflict: "You already have 5 tokens. Revoke one first.", generic: "Something went wrong, try again in a few minutes." },
  },
} satisfies Record<Locale, unknown>;

export function IdeTokens({ locale }: { locale: Locale }) {
  const t = TEXT[locale];
  const [tokens, setTokens] = useState<Token[] | null>(null);
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<number | null>(null);
  const [state, setState] = useState<{ isBusy: boolean; error?: string }>({ isBusy: false });
  const { isCopied, copy } = useCopy();
  const date = (iso: string) => new Intl.DateTimeFormat(intlLocale(locale), { day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(iso));

  const load = useCallback(() => {
    api<Token[]>("/me/ide-tokens")
      .then(setTokens)
      .catch(() => setTokens([]));
  }, []);
  useEffect(load, [load]);

  async function run(action: () => Promise<void>) {
    setState({ isBusy: true });
    try {
      await action();
      setState({ isBusy: false });
    } catch (cause) {
      // Chủ site đang đăng nhập hộ: API chặn tạo / thu hồi token (403 impersonation_blocked), hiện đúng lý do thay vì lỗi chung.
      const blocked = cause instanceof ApiError && cause.code === IMPERSONATION_BLOCKED;
      setState({ isBusy: false, error: blocked ? impersonationBlockedMessage(locale) : cause instanceof ApiError && cause.status === 409 ? t.errors.conflict : t.errors.generic });
    }
  }

  return (
    <div className="grid gap-6">
      {secret ? (
        <section aria-labelledby="ide-new" className="border border-primary bg-card p-5 sm:p-6">
          <h2 id="ide-new" className="text-subhead text-foreground">
            {t.newTitle}
          </h2>
          <p className="mt-1 text-ui text-muted-foreground">{t.newHint}</p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 overflow-x-auto border border-border bg-muted px-3 py-2 font-mono text-ui break-all text-foreground">{secret}</code>
            <Button type="button" variant="outline" onClick={() => void copy(secret)} aria-live="polite">
              {isCopied ? <Check /> : <Copy />}
              {isCopied ? t.copied : t.copy}
            </Button>
          </div>
          <Button type="button" className="mt-4" onClick={() => setSecret(null)}>
            {t.done}
          </Button>
        </section>
      ) : (
        <section aria-labelledby="ide-create" className="border border-border bg-card p-5 sm:p-6">
          <h2 id="ide-create" className="text-subhead text-foreground">
            {t.createTitle}
          </h2>
          <p className="mt-1 text-ui text-muted-foreground">{t.createLead}</p>
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                const created = await api<{ token: string; info: Token }>("/me/ide-tokens", { method: "POST", body: { name: name.trim() } });
                setSecret(created.token);
                setName("");
                load();
              });
            }}
          >
            <div className="grid min-w-0 flex-1 basis-60 gap-1.5">
              <Label htmlFor="ide-name">{t.name}</Label>
              <Input id="ide-name" value={name} maxLength={60} required onChange={(event) => setName(event.target.value)} placeholder="MacBook IntelliJ" />
            </div>
            <Button type="submit" disabled={state.isBusy || !name.trim()}>
              <KeyRound />
              {state.isBusy ? t.creating : t.create}
            </Button>
          </form>
        </section>
      )}
      {state.error && (
        <p role="alert" className="text-ui text-destructive">
          {state.error}
        </p>
      )}
      <section aria-labelledby="ide-list">
        <h2 id="ide-list" className="text-subhead text-foreground">
          {t.listTitle}
        </h2>
        {tokens === null ? (
          <div className="mt-3 h-24 animate-pulse rounded-2xl border border-border bg-card" />
        ) : tokens.length === 0 ? (
          <p className="mt-3 text-ui text-muted-foreground">{t.empty}</p>
        ) : (
          <ul className="mt-3 overflow-clip rounded-2xl border border-border bg-card">
            {tokens.map((token) => (
              <li key={token.id} className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border px-5 py-4 last:border-b-0">
                <div className="min-w-0 flex-1 basis-56">
                  <p className="truncate text-item text-foreground">{token.name}</p>
                  <p className="mt-0.5 font-mono text-meta text-muted-foreground">{token.prefix}…</p>
                </div>
                <dl className="flex flex-wrap gap-x-6 gap-y-1 text-meta text-muted-foreground">
                  <div>
                    <dt className="inline">{t.created}: </dt>
                    <dd className="inline text-foreground tabular-nums">{date(token.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="inline">{t.lastUsed}: </dt>
                    <dd className="inline text-foreground tabular-nums">{token.lastUsedAt ? date(token.lastUsedAt) : t.never}</dd>
                  </div>
                  <div>
                    <dt className="inline">{t.expires}: </dt>
                    <dd className="inline text-foreground tabular-nums">{date(token.expiresAt)}</dd>
                  </div>
                </dl>
                {confirmId === token.id ? (
                  <div className="flex items-center gap-2">
                    <Button type="button" size="sm" variant="destructive" disabled={state.isBusy} onClick={() => void run(async () => (await api(`/me/ide-tokens/${token.id}`, { method: "DELETE" }), setConfirmId(null), load()))}>
                      {t.confirm}
                    </Button>
                    <Button type="button" size="sm" variant="ghost" onClick={() => setConfirmId(null)}>
                      {t.cancel}
                    </Button>
                  </div>
                ) : (
                  <Button type="button" size="sm" variant="outline" onClick={() => setConfirmId(token.id)}>
                    {t.revoke}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
