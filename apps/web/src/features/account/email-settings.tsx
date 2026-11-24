"use client";

import { useState } from "react";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { NewsletterOptIn } from "./newsletter-opt-in";
import { accountStrings } from "./strings";

type Preferences = { notifyNewPosts: boolean; locale: Locale };

// Cài đặt email ở /me: bật/tắt bản tin. Lưu ngay khi bấm; ngôn ngữ thư theo ngôn ngữ trang đang xem.
export function EmailSettings({ locale }: { locale: Locale }) {
  const text = accountStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const [saved, setSaved] = useState<boolean | null>(null);
  const [state, setState] = useState<{ isSaving: boolean; message?: string; isError?: boolean }>({ isSaving: false });
  if (isLoading || !user) return null;
  const checked = saved ?? Boolean(user.notifyNewPosts);

  async function change(next: boolean) {
    setSaved(next);
    setState({ isSaving: true });
    try {
      const result = await api<Preferences>("/me/preferences", { method: "PUT", body: { notifyNewPosts: next, locale } });
      setSaved(result.notifyNewPosts);
      setState({ isSaving: false, message: text.settings.saved });
    } catch (cause) {
      setSaved(!next);
      setState({ isSaving: false, message: `${text.settings.failed} ${cause instanceof Error ? cause.message : ""}`.trim(), isError: true });
    }
  }

  return (
    <section className="px-4 pb-12 sm:px-8">
      <div className="mx-auto max-w-[44rem] border border-border bg-card p-5">
        <h2 className="mb-4 text-[17px] font-semibold text-foreground">{text.settings.title}</h2>
        <NewsletterOptIn locale={locale} id="settings-notify" checked={checked} disabled={state.isSaving} onChange={change} />
        {state.message && (
          <p role={state.isError ? "alert" : "status"} className={state.isError ? "mt-3 text-sm text-destructive" : "mt-3 text-sm text-success"}>
            {state.message}
          </p>
        )}
      </div>
    </section>
  );
}
