"use client";

import { useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { api } from "@/features/api/client";
import { useCurrentUser } from "@/features/auth/current-user";
import type { Locale } from "@/lib/i18n";
import { isMailOn, supportsMailSwitch, type MarketingResult } from "./marketing";
import { NewsletterOptIn } from "./newsletter-opt-in";
import { accountStrings } from "./strings";

type Preferences = { notifyNewPosts: boolean; locale: Locale };
type Saved = { notify?: boolean; consent?: MarketingResult };
type Status = { isSaving: boolean; message?: string; isError?: boolean };

// Cài đặt email ở /me: công tắc chung (nhắc ôn, gợi ý học, ưu đãi; bật sẵn, tắt thì mọi thư này dừng, kể cả bài mới) và bản
// tin bài mới. Lưu ngay khi bấm; ngôn ngữ thư theo ngôn ngữ trang đang xem. API cũ chưa có công tắc: chỉ hiện ô bản tin.
export function EmailSettings({ locale }: { locale: Locale }) {
  const text = accountStrings(locale);
  const { user, isLoading } = useCurrentUser();
  const [saved, setSaved] = useState<Saved>({});
  const [state, setState] = useState<Status>({ isSaving: false });
  if (isLoading || !user) return null;
  const consent = saved.consent ?? user;
  const notify = saved.notify ?? Boolean(user.notifyNewPosts);
  const hasSwitch = supportsMailSwitch(user);
  const isOn = isMailOn(consent);
  const fail = (cause: unknown) => setState({ isSaving: false, message: `${text.settings.failed} ${cause instanceof Error ? cause.message : ""}`.trim(), isError: true });

  async function changeNotify(next: boolean) {
    setSaved((value) => ({ ...value, notify: next }));
    setState({ isSaving: true });
    try {
      const result = await api<Preferences>("/me/preferences", { method: "PUT", body: { notifyNewPosts: next, locale } });
      setSaved((value) => ({ ...value, notify: result.notifyNewPosts }));
      setState({ isSaving: false, message: text.settings.saved });
    } catch (cause) {
      setSaved((value) => ({ ...value, notify: !next }));
      fail(cause);
    }
  }

  async function changeConsent(next: boolean) {
    setState({ isSaving: true });
    try {
      const result = await api<MarketingResult>("/me/marketing", { method: "PUT", body: { consent: next, source: "settings" } });
      setSaved({ consent: result, notify: result.notifyNewPosts ?? notify });
      setState({ isSaving: false, message: text.settings.saved });
    } catch (cause) {
      fail(cause);
    }
  }

  const m = text.marketing;
  return (
    <section className="px-4 pb-12 sm:px-8">
      <div className="mx-auto flex max-w-[44rem] flex-col gap-5 border border-border bg-card p-5">
        <h2 className="text-item text-foreground">{text.settings.title}</h2>
        {hasSwitch && (
          <div className="flex items-start gap-3">
            <Checkbox id="settings-consent" checked={isOn} disabled={state.isSaving} onCheckedChange={(value) => changeConsent(value === true)} aria-describedby="settings-consent-hint" className="mt-0.5" />
            <div className="flex flex-col gap-0.5 text-left">
              <label htmlFor="settings-consent" className="cursor-pointer text-ui leading-6 font-medium text-foreground">
                {m.setting}
              </label>
              <p id="settings-consent-hint" className="text-sm leading-5 text-muted-foreground">
                {isOn ? m.settingHint : m.optedOut}
              </p>
            </div>
          </div>
        )}
        <NewsletterOptIn locale={locale} id="settings-notify" checked={notify && (isOn || !hasSwitch)} disabled={state.isSaving || (hasSwitch && !isOn)} onChange={changeNotify} />
        {state.message && (
          <p role={state.isError ? "alert" : "status"} className={state.isError ? "text-sm text-destructive" : "text-sm text-success"}>
            {state.message}
          </p>
        )}
      </div>
    </section>
  );
}
