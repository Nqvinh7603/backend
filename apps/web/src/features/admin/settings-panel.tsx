"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Skeleton } from "@/components/ui/skeleton";
import { api, ApiError, type SignupMode } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { LoadError } from "./list-states";
import { adminStrings } from "./strings";

// Chế độ đăng ký: mở cho mọi tài khoản Google, hay chỉ người được mời.
export function SettingsPanel({ locale }: { locale: Locale }) {
  const text = adminStrings(locale);
  const [mode, setMode] = useState<SignupMode | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [isSaving, setSaving] = useState(false);

  useEffect(() => {
    api<{ signupMode: SignupMode }>("/admin/settings").then(
      (settings) => {
        setMode(settings.signupMode);
        setLoadError(null);
      },
      (cause: unknown) => setLoadError(cause instanceof ApiError ? cause.message : String(cause)),
    );
  }, [attempt]);

  // Đổi ngay trên màn (lạc quan), lỗi thì trả về lựa chọn cũ và báo; đang lưu thì khoá để không gửi hai lần.
  async function choose(next: SignupMode) {
    if (isSaving || next === mode) return;
    const previous = mode;
    setMode(next);
    setSaving(true);
    try {
      await api("/admin/settings", { method: "PUT", body: { signupMode: next } });
      toast.success(text.settings.saved);
    } catch (cause) {
      setMode(previous);
      toast.error(cause instanceof ApiError ? cause.message : String(cause));
    } finally {
      setSaving(false);
    }
  }

  if (loadError) return <LoadError locale={locale} message={loadError} onRetry={() => (setLoadError(null), setAttempt((value) => value + 1))} className="max-w-2xl" />;
  if (!mode) {
    return (
      <section aria-busy="true" className="grid max-w-2xl gap-3 border border-border bg-card p-5 sm:grid-cols-2">
        <Skeleton className="h-5 w-40 sm:col-span-2" />
        <Skeleton className="h-20" />
        <Skeleton className="h-20" />
      </section>
    );
  }

  const options: { value: SignupMode; title: string; body: string }[] = [
    { value: "OPEN", title: text.settings.open, body: text.settings.openBody },
    { value: "INVITE_ONLY", title: text.settings.inviteOnly, body: text.settings.inviteOnlyBody },
  ];

  return (
    <section className="max-w-2xl bg-card p-5 border border-border">
      <h2 className="text-base font-bold text-foreground">{text.settings.signup}</h2>
      <div role="radiogroup" className="mt-4 grid gap-3 sm:grid-cols-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={mode === option.value}
            aria-disabled={isSaving}
            onClick={() => choose(option.value)}
            className={cn("cursor-pointer border p-4 text-left transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring/50 aria-disabled:cursor-progress", mode === option.value ? "border-primary bg-primary-light" : "border-border hover:bg-item-hover")}
          >
            <span className={cn("block text-sm font-semibold", mode === option.value ? "text-primary" : "text-foreground")}>{option.title}</span>
            <span className="mt-1 block text-sm text-muted-foreground">{option.body}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
