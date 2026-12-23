"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/features/api/client";
import type { Locale } from "@/lib/i18n";
import { copyText, useCopy } from "@/lib/use-copy";
import { facebookShareUrl, daysAvailable, threadsShareUrl, type MyReferral } from "./share";
import { referralStrings } from "./strings";

// Trang /me/invite: link mời riêng (API tạo mã lần đầu mở trang), nút chép, chia sẻ, cách thưởng và số liệu của bạn.
export function InvitePanel({ locale }: { locale: Locale }) {
  const t = referralStrings(locale);
  const [referral, setReferral] = useState<MyReferral | null>(null);
  const [hasError, setError] = useState(false);
  const [zaloNote, setZaloNote] = useState(false);
  const { isCopied, copy } = useCopy();

  useEffect(() => {
    api<MyReferral>("/me/referral").then(setReferral, () => setError(true));
  }, []);

  async function shareZalo(link: string) {
    // Máy có bảng chia sẻ (điện thoại): chọn Zalo ở đó. Không có hoặc người dùng huỷ: chép link.
    if (typeof navigator.share === "function") {
      try {
        await navigator.share({ text: t.shareMessage, url: link });
        return;
      } catch {
        // Huỷ hay không hỗ trợ: rơi xuống chép link.
      }
    }
    if (await copyText(link)) setZaloNote(true);
  }

  if (hasError) {
    return (
      <p role="alert" className="text-ui text-destructive">
        {t.error}
      </p>
    );
  }

  const stats = referral
    ? [
        { value: referral.joined, label: t.stats.joined },
        { value: referral.daysEarned, label: t.stats.days },
        { value: daysAvailable(referral), label: t.stats.left },
      ]
    : null;

  return (
    <div className="mt-8 grid gap-6">
      <section aria-labelledby="invite-link" className="border border-border bg-card p-5 sm:p-6">
        <h2 id="invite-link" className="text-subhead text-foreground">
          {t.linkLabel}
        </h2>
        {referral ? (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 basis-64 overflow-x-auto border border-border bg-muted px-3 py-2 font-mono text-ui break-all text-foreground">{referral.link}</code>
              <Button type="button" aria-live="polite" onClick={() => void copy(referral.link)}>
                {isCopied ? <Check /> : <Copy />}
                {isCopied ? t.copied : t.copy}
              </Button>
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <a href={threadsShareUrl(referral.link, t.shareMessage)} target="_blank" rel="noopener noreferrer">
                  {t.shareThreads}
                </a>
              </Button>
              <Button asChild variant="outline" size="sm">
                <a href={facebookShareUrl(referral.link)} target="_blank" rel="noopener noreferrer">
                  {t.shareFacebook}
                </a>
              </Button>
              <Button type="button" variant="outline" size="sm" onClick={() => void shareZalo(referral.link)}>
                {t.shareZalo}
              </Button>
              {zaloNote && (
                <span role="status" className="text-meta text-muted-foreground">
                  {t.zaloCopied}
                </span>
              )}
            </div>
          </>
        ) : (
          <div className="mt-3 h-[154px] animate-pulse rounded-xl bg-muted motion-reduce:animate-none sm:h-[88px]" />
        )}
        <ul className="mt-5 grid gap-1.5 border-t border-border pt-4 text-ui text-muted-foreground">
          {t.how.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      <section aria-label={t.title}>
        {stats ? (
          <dl className="grid grid-cols-1 overflow-clip rounded-2xl border border-border bg-card sm:grid-cols-3">
            {stats.map((stat) => (
              <div key={stat.label} className="border-b border-border px-5 py-4 last:border-b-0 sm:border-r sm:border-b-0 sm:last:border-r-0">
                <dd className="text-title font-bold text-foreground tabular-nums">{stat.value}</dd>
                <dt className="mt-0.5 text-meta text-muted-foreground">{stat.label}</dt>
              </div>
            ))}
          </dl>
        ) : (
          <div className="h-[268px] animate-pulse rounded-2xl border border-border bg-card motion-reduce:animate-none sm:h-[90px]" />
        )}
        {referral && referral.pending > 0 && <p className="mt-3 text-meta text-muted-foreground">{t.pending(referral.pending)}</p>}
      </section>
    </div>
  );
}
