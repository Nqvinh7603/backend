"use client";

import { TriangleAlert } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { consentCookie } from "@/features/account/marketing";
import { NewsletterOptIn, optInQuery } from "@/features/account/newsletter-opt-in";
import { api, type InvitePreview } from "@/features/api/client";
import { GoogleMark } from "@/features/auth/google-mark";
import type { Locale } from "@/lib/i18n";
import { adminStrings, roleLabel } from "./strings";

// Trang mở từ link mời: xem lời mời còn dùng được không, rồi sang Google đăng nhập kèm token.
export function InviteAccept({ locale, token }: { locale: Locale; token: string }) {
  const text = adminStrings(locale);
  const searchParams = useSearchParams();
  const [state, setState] = useState<{ invite?: InvitePreview; isInvalid?: boolean }>({});
  const [notifyNewPosts, setNotifyNewPosts] = useState(false);

  useEffect(() => {
    api<InvitePreview>(`/invites/${encodeURIComponent(token)}`)
      .then((invite) => setState({ invite }))
      .catch(() => setState({ isInvalid: true }));
  }, [token]);

  const isMismatch = searchParams.get("error") === "email_mismatch";
  const heading = "text-title-sm text-foreground sm:text-title";

  if (state.isInvalid) {
    return (
      <div>
        <h1 className={heading}>{text.invite.invalid}</h1>
        <p className="mt-2 text-lead text-muted-foreground">{text.invite.invalidBody}</p>
      </div>
    );
  }
  if (!state.invite)
    return (
      <div aria-busy="true" className="flex flex-col gap-3">
        <span className="h-9 w-4/5 animate-pulse bg-muted" />
        <span className="h-5 w-full animate-pulse bg-muted" />
        <span className="mt-6 h-12 w-full animate-pulse bg-muted" />
      </div>
    );
  return (
    <div>
      <h1 className={heading}>{text.invite.title}</h1>
      <p className="mt-2 text-lead break-words text-muted-foreground">{text.invite.body(roleLabel(text, state.invite.role, state.invite.roleName), state.invite.email)}</p>
      {isMismatch && (
        <p role="alert" className="mt-6 flex items-start gap-2.5 bg-destructive/10 px-3.5 py-3 text-ui leading-6 text-destructive">
          <TriangleAlert className="mt-1 size-4 shrink-0" />
          {text.invite.mismatch}
        </p>
      )}
      <div className="mt-6">
        <NewsletterOptIn locale={locale} id="invite-notify" kind="marketing" checked={notifyNewPosts} onChange={setNotifyNewPosts} />
      </div>
      {/* /api/auth/login là route của Spring Boot chuyển sang Google: phải tải hẳn trang. */}
      <a href={`/api/auth/login?invite=${encodeURIComponent(token)}${notifyNewPosts ? `&${optInQuery(true, locale)}` : ""}`}
        onClick={() => {
          document.cookie = consentCookie(notifyNewPosts, location.protocol === "https:");
        }}
        className="mt-6 flex h-12 items-center justify-center gap-3 border border-border-strong bg-card text-ui font-semibold text-foreground transition-colors hover:bg-item-hover">
        <GoogleMark className="size-5" />
        {text.invite.accept}
      </a>
      <p className="mt-3 text-desc text-muted-foreground">{text.invite.mustMatch}</p>
    </div>
  );
}
