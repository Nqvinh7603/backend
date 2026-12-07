"use client";

import Link from "next/link";
import { intlLocale } from "@/lib/format";
import type { Locale } from "@/lib/i18n";
import { LoadError } from "./list-states";
import { pageHref } from "./sections";
import { useResource } from "./use-resource";

type ReferralOverview = { rewardedThisMonth: number; referrerDaysThisMonth: number; pending: number; topReferrers: { userId: number; name: string | null; email: string; rewarded: number }[] };

const REFERRAL_TEXT = {
  vi: { title: "Mời bạn bè (tháng này)", rewarded: "Lời mời được thưởng", days: "Ngày Pro cho người mời", pending: "Đang chờ bạn học đủ", review: "Xem lời mời bị chặn, chờ lâu", top: "Mời nhiều nhất", none: "Chưa có lời mời nào được thưởng tháng này." },
  en: { title: "Referrals (this month)", rewarded: "Rewarded invites", days: "Pro days to referrers", pending: "Waiting for the friend to study", review: "Review blocked or stalled invites", top: "Top referrers", none: "No rewarded invites this month yet." },
};

// Chương trình mời bạn bè (GET /api/admin/referrals, quyền users.read): ba con số của tháng và người mời nhiều nhất. Số
// "đang chờ" và lối "Xem lời mời…" mở trang Giới thiệu (/admin/referrals/).
export function ReferralsBlock({ locale }: { locale: Locale }) {
  const text = REFERRAL_TEXT[locale];
  const referrals = useResource<ReferralOverview>("/admin/referrals");
  const data = referrals.data;
  if (!data) return referrals.error ? <LoadError locale={locale} message={referrals.error} onRetry={referrals.reload} /> : null;
  const number = new Intl.NumberFormat(intlLocale(locale));
  const cells = [
    { key: "rewarded", value: data.rewardedThisMonth, label: text.rewarded },
    { key: "days", value: data.referrerDaysThisMonth, label: text.days },
    { key: "pending", value: data.pending, label: text.pending },
  ];
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="text-subhead text-foreground">{text.title}</h2>
        <Link href={pageHref(locale, "referrals")} className="text-ui font-semibold text-primary hover:underline">
          {text.review}
        </Link>
      </div>
      <dl className="grid gap-px border border-border bg-border sm:grid-cols-3">
        {cells.map((cell) => (
          <div key={cell.key} className="flex flex-col bg-card p-5">
            <dt className="order-2 mt-1 text-caption text-muted-foreground">{cell.label}</dt>
            <dd className="order-1 text-stat text-foreground tabular-nums">
              {cell.key === "pending" ? (
                <Link href={pageHref(locale, "referrals", { status: "PENDING" })} className="hover:text-primary hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                  {number.format(cell.value)}
                </Link>
              ) : (
                number.format(cell.value)
              )}
            </dd>
          </div>
        ))}
      </dl>
      {data.topReferrers.length === 0 ? (
        <p className="mt-3 text-meta text-muted-foreground">{text.none}</p>
      ) : (
        <>
          <h3 className="mt-5 mb-2 text-label text-muted-foreground">{text.top}</h3>
          <ol className="divide-y divide-border border-y border-border">
            {data.topReferrers.map((referrer) => (
              <li key={referrer.userId} className="flex items-baseline justify-between gap-4 py-2.5">
                <span className="min-w-0 truncate text-ui text-foreground" title={referrer.email}>
                  {referrer.name || referrer.email}
                  {referrer.name && <span className="ml-2 text-meta text-muted-foreground">{referrer.email}</span>}
                </span>
                <span className="text-ui font-semibold text-foreground tabular-nums">{number.format(referrer.rewarded)}</span>
              </li>
            ))}
          </ol>
        </>
      )}
    </section>
  );
}
