"use client";

import { useEffect, useState } from "react";
import { api, ApiError, type SignupMode } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { adminStrings } from "./strings";

// Chế độ đăng ký: mở cho mọi tài khoản Google, hay chỉ người được mời.
export function SettingsPanel({ locale }: { locale: Locale }) {
  const text = adminStrings(locale);
  const [mode, setMode] = useState<SignupMode | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    api<{ signupMode: SignupMode }>("/admin/settings")
      .then((settings) => setMode(settings.signupMode))
      .catch((cause) => setMessage(cause instanceof ApiError ? cause.message : String(cause)));
  }, []);

  async function choose(next: SignupMode) {
    setMode(next);
    try {
      await api("/admin/settings", { method: "PUT", body: { signupMode: next } });
      setMessage(text.settings.saved);
    } catch (cause) {
      setMessage(cause instanceof ApiError ? cause.message : String(cause));
    }
  }

  const options: { value: SignupMode; title: string; body: string }[] = [
    { value: "OPEN", title: text.settings.open, body: text.settings.openBody },
    { value: "INVITE_ONLY", title: text.settings.inviteOnly, body: text.settings.inviteOnlyBody },
  ];

  return (
    <section className="max-w-2xl rounded-2xl bg-card p-5 shadow-card ring-1 ring-black/3 dark:ring-white/10">
      <h2 className="text-base font-bold text-foreground">{text.settings.signup}</h2>
      <div role="radiogroup" className="mt-4 grid gap-3 sm:grid-cols-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={mode === option.value}
            onClick={() => choose(option.value)}
            className={cn("cursor-pointer rounded-xl border p-4 text-left transition-colors", mode === option.value ? "border-primary bg-primary-light" : "border-border hover:bg-item-hover")}
          >
            <span className={cn("block text-sm font-semibold", mode === option.value ? "text-primary" : "text-foreground")}>{option.title}</span>
            <span className="mt-1 block text-sm text-muted-foreground">{option.body}</span>
          </button>
        ))}
      </div>
      {message && <p className="mt-3 text-sm text-muted-foreground">{message}</p>}
    </section>
  );
}
