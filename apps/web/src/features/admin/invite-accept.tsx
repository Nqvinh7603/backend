"use client";

import { MailCheck, TriangleAlert } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { NewsletterOptIn, optInQuery } from "@/features/account/newsletter-opt-in";
import { api, type InvitePreview } from "@/features/api/client";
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
  const card = "mx-auto mt-10 flex max-w-md flex-col items-center gap-3 bg-card p-8 text-center border border-border";

  if (state.isInvalid) {
    return (
      <div className={card}>
        <span className="flex size-12 items-center justify-center bg-warning-bg text-warning">
          <TriangleAlert className="size-6" />
        </span>
        <h1 className="text-xl font-bold text-foreground">{text.invite.invalid}</h1>
        <p className="text-sm text-muted-foreground">{text.invite.invalidBody}</p>
      </div>
    );
  }
  if (!state.invite) return <div className={`${card} h-64 animate-pulse`} />;
  return (
    <div className={card}>
      <span className="flex size-12 items-center justify-center bg-primary-light text-primary">
        <MailCheck className="size-6" />
      </span>
      <h1 className="text-xl font-bold text-foreground">{text.invite.title}</h1>
      <p className="text-sm text-muted-foreground">{text.invite.body(roleLabel(text, state.invite.role, state.invite.roleName), state.invite.email)}</p>
      {isMismatch && <p className="bg-destructive/10 px-3 py-2 text-sm text-destructive">{text.invite.mismatch}</p>}
      <div className="mt-2 w-full border-t border-border pt-4">
        <NewsletterOptIn locale={locale} id="invite-notify" checked={notifyNewPosts} onChange={setNotifyNewPosts} />
      </div>
      <Button asChild className="mt-2 h-12 w-full text-sm font-semibold">
        <a href={`/api/auth/login?invite=${encodeURIComponent(token)}${notifyNewPosts ? `&${optInQuery(true, locale)}` : ""}`}>{text.invite.accept}</a>
      </Button>
      <p className="text-xs text-muted-foreground">{text.invite.mustMatch}</p>
    </div>
  );
}
